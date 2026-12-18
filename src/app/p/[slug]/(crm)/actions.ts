"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { zonedToUtc } from "@/lib/dates";
import { caughtError, dbError } from "@/lib/errors";
import { IMPORT_BATCH_SIZE, type ImportLeadRow, type ImportLeadsResult, phoneKey } from "@/lib/lead-import";
import { authorizeProject, getLookups } from "@/lib/project";
import { RECORDINGS_BUCKET } from "@/lib/recordings";
import type { ActionResult, AppointmentStatus } from "@/lib/types";
import { idOrNull, str } from "@/lib/utils";

type Ctx = Awaited<ReturnType<typeof authorizeProject>>;

async function run<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    const result = await fn();
    if (result.ok) refresh();
    return result;
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, error: caughtError(e) };
  }
}

function wallToIso(v: FormDataEntryValue | null, tz: string) {
  const s = str(v);
  return s ? zonedToUtc(s, tz).toISOString() : null;
}

async function logActivity(ctx: Ctx, leadId: string, type: string, body: string) {
  await ctx.supabase.from("lead_activities").insert({
    project_id: ctx.project.id,
    lead_id: leadId,
    type,
    body,
    created_by: ctx.user.id,
  });
}

async function addFollowUpTask(ctx: Ctx, title: string, dueAt: string, leadId: string | null, notes: string | null = null) {
  const { error } = await ctx.supabase.from("tasks").insert({
    project_id: ctx.project.id,
    title: title.slice(0, 200),
    notes,
    due_at: dueAt,
    lead_id: leadId,
    assigned_to: ctx.user.id,
    created_by: ctx.user.id,
  });
  return !error;
}

const REPEAT_ON_OTHERS_LEAD = "This phone number is already on a lead that isn't assigned to you, so it was logged as a repeat enquiry on that lead.";

async function canSeeLead(ctx: Ctx, leadId: string) {
  const { data } = await ctx.supabase.from("leads").select("id").eq("id", leadId).maybeSingle();
  return Boolean(data);
}

async function moveLeadToStageLike(ctx: Ctx, leadId: string, pattern: string) {
  const { stages } = await getLookups(ctx.project.slug);
  const target = stages.find((s) => s.kind === "open" && s.name.toLowerCase().includes(pattern));
  if (!target) return;
  const { data: lead } = await ctx.supabase.from("leads").select("stage_id").eq("id", leadId).maybeSingle();
  const current = stages.find((s) => s.id === lead?.stage_id);
  if (lead && current?.kind === "open" && current.id !== target.id) {
    await ctx.supabase.from("leads").update({ stage_id: target.id }).eq("id", leadId);
  }
}

export async function createLead(slug: string, formData: FormData) {
  return run<{ id: string; repeat: boolean }>(async () => {
    const ctx = await authorizeProject(slug);
    const { sources, services } = await getLookups(slug);
    const sourceId = idOrNull(formData.get("source_id"));
    const serviceId = idOrNull(formData.get("service_id"));

    const { data, error } = await ctx.supabase.rpc("capture_lead", {
      p_project: ctx.project.id,
      p_name: str(formData.get("name")),
      p_phone: str(formData.get("phone")),
      p_email: str(formData.get("email")),
      p_source: sources.find((s) => s.id === sourceId)?.name ?? null,
      p_service: services.find((s) => s.id === serviceId)?.name ?? null,
      p_branch_id: idOrNull(formData.get("branch_id")),
      p_assigned_to: ctx.isAgent ? ctx.user.id : idOrNull(formData.get("assigned_to")),
      p_notes: str(formData.get("notes")),
      p_stage_id: idOrNull(formData.get("stage_id")),
      p_follow_up_at: wallToIso(formData.get("follow_up_at"), ctx.tz),
    });
    if (error) return { ok: false, error: dbError(error) };
    const result = data as { id: string; repeat: boolean };
    if (result.repeat && ctx.isAgent && !(await canSeeLead(ctx, result.id))) {
      return { ok: true, message: REPEAT_ON_OTHERS_LEAD };
    }
    return {
      ok: true,
      data: result,
      message: result.repeat ? "Phone already exists — logged as a repeat enquiry" : "Lead added",
    };
  });
}

const importText = (max: number) => z.string().trim().max(max).nullable().transform((s) => s || null);
const importId = z.guid().nullable();
const importRowsSchema = z
  .array(
    z.object({
      row: z.number().int().positive(),
      name: importText(200),
      phone: importText(40),
      email: importText(320),
      source: importText(120),
      service: importText(120),
      branch_id: importId,
      stage_id: importId,
      assigned_to: importId,
      follow_up_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable(),
      notes: importText(5000),
    }),
  )
  .min(1)
  .max(IMPORT_BATCH_SIZE);

export async function importLeads(slug: string, rows: ImportLeadRow[], fileName: string) {
  return run<ImportLeadsResult>(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const parsed = importRowsSchema.safeParse(rows);
    if (!parsed.success) return { ok: false, error: "Some rows have invalid data. Re-check the file and try again." };

    const groups = new Map<string, typeof parsed.data>();
    for (const r of parsed.data) {
      const key = phoneKey(r.phone);
      const k = key.length >= 7 ? key : `row:${r.row}`;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }

    const result: ImportLeadsResult = { created: 0, repeats: 0, failed: [] };
    const createdIds: string[] = [];
    const queue = [...groups.values()];
    const worker = async () => {
      for (let group = queue.shift(); group; group = queue.shift()) {
        for (const r of group) {
          const { data, error } = await ctx.supabase.rpc("capture_lead", {
            p_project: ctx.project.id,
            p_name: r.name,
            p_phone: r.phone,
            p_email: r.email,
            p_source: r.source,
            p_service: r.service,
            p_branch_id: r.branch_id,
            p_assigned_to: r.assigned_to,
            p_notes: r.notes,
            p_stage_id: r.stage_id,
            p_follow_up_at: r.follow_up_at ? zonedToUtc(r.follow_up_at, ctx.tz).toISOString() : null,
          });
          if (error) {
            result.failed.push({ row: r.row, error: dbError(error) });
            continue;
          }
          const lead = data as { id: string; repeat: boolean };
          if (lead.repeat) result.repeats++;
          else {
            result.created++;
            createdIds.push(lead.id);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));

    if (createdIds.length) {
      await ctx.supabase.from("lead_activities").insert(
        createdIds.map((id) => ({
          project_id: ctx.project.id,
          lead_id: id,
          type: "system",
          body: `Imported from ${fileName.slice(0, 200)}`,
          created_by: ctx.user.id,
        })),
      );
    }
    result.failed.sort((a, b) => a.row - b.row);
    return { ok: true, data: result };
  });
}

export async function updateLead(slug: string, leadId: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const name = str(formData.get("name"));
    if (!name) return { ok: false, error: "Name is required" };
    const { data: current } = await ctx.supabase
      .from("leads")
      .select("contact_id")
      .eq("id", leadId)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (!current) return { ok: false, error: "This lead no longer exists. Refresh the page." };
    const { stages } = await getLookups(slug);
    const requested = stages.find((s) => s.id === idOrNull(formData.get("stage_id")));
    const convert = !current.contact_id && requested?.kind === "won";
    const stageId = current.contact_id || convert ? undefined : requested?.id;
    const { error } = await ctx.supabase
      .from("leads")
      .update({
        name,
        phone: str(formData.get("phone")),
        email: str(formData.get("email")),
        stage_id: stageId,
        source_id: idOrNull(formData.get("source_id")),
        service_id: idOrNull(formData.get("service_id")),
        branch_id: idOrNull(formData.get("branch_id")),
        assigned_to: ctx.isAgent ? undefined : idOrNull(formData.get("assigned_to")),
        notes: str(formData.get("notes")),
        follow_up_at: wallToIso(formData.get("follow_up_at"), ctx.tz),
      })
      .eq("id", leadId)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    if (convert) {
      const { error: e2 } = await ctx.supabase.rpc("convert_lead", { p_lead: leadId });
      if (e2) return { ok: false, error: dbError(e2) };
      await ctx.supabase.from("leads").update({ stage_id: requested.id }).eq("id", leadId);
      return { ok: true, message: `Lead updated and converted to ${ctx.project.contact_label.toLowerCase()}` };
    }
    return { ok: true, message: "Lead updated" };
  });
}

const assignLeadsSchema = z.object({
  leadIds: z.array(z.guid()).min(1).max(100),
  memberId: z.guid().nullable(),
});

export async function assignLeads(slug: string, leadIds: string[], memberId: string | null) {
  return run<{ count: number }>(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const parsed = assignLeadsSchema.safeParse({ leadIds: [...new Set(leadIds)], memberId });
    if (!parsed.success) return { ok: false, error: "Select between 1 and 100 leads to assign." };

    const { members } = await getLookups(slug);
    const member = memberId ? members.find((m) => m.user_id === memberId && m.is_active) : null;
    if (memberId && !member) return { ok: false, error: "That team member is no longer active in this project." };
    const name = member ? member.profile?.full_name || member.profile?.email || "Unknown" : null;

    const { data: changed, error } = await ctx.supabase
      .from("leads")
      .update({ assigned_to: memberId })
      .eq("project_id", ctx.project.id)
      .in("id", parsed.data.leadIds)
      .or(memberId ? `assigned_to.is.null,assigned_to.neq.${memberId}` : "assigned_to.not.is.null")
      .select("id");
    if (error) return { ok: false, error: dbError(error) };

    if (changed.length) {
      await ctx.supabase.from("lead_activities").insert(
        changed.map(({ id }) => ({
          project_id: ctx.project.id,
          lead_id: id,
          type: "system",
          body: name ? `Assigned to ${name}` : "Unassigned",
          created_by: ctx.user.id,
        })),
      );
    }

    const n = changed.length;
    const noun = n === 1 ? "lead" : "leads";
    const message = n === 0 ? "No changes — already assigned that way" : name ? `${n} ${noun} assigned to ${name}` : `${n} ${noun} unassigned`;
    return { ok: true, data: { count: n }, message };
  });
}

const ACTIVE_APPOINTMENT: AppointmentStatus[] = ["scheduled", "confirmed", "rescheduled"];

export async function getUpcomingAppointment(slug: string, leadId: string): Promise<string | null> {
  try {
    const ctx = await authorizeProject(slug);
    const { data } = await ctx.supabase
      .from("appointments")
      .select("scheduled_at")
      .eq("project_id", ctx.project.id)
      .eq("lead_id", leadId)
      .in("status", ACTIVE_APPOINTMENT)
      .gte("scheduled_at", new Date().toISOString())
      .order("scheduled_at")
      .limit(1)
      .maybeSingle();
    return data?.scheduled_at ?? null;
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

export type StageMoveOptions = { followUp?: string | null; cancelAppointments?: boolean; task?: string };

export async function moveLeadStage(slug: string, leadId: string, stageId: string, { followUp, cancelAppointments, task }: StageMoveOptions = {}) {
  return run(async () => {
    const taskTitle = task?.trim();
    if (task !== undefined && (!taskTitle || !followUp)) return { ok: false, error: "Add a task for the follow-up" };
    const ctx = await authorizeProject(slug);
    const { stages } = await getLookups(slug);
    const stage = stages.find((s) => s.id === stageId);
    if (!stage) return { ok: false, error: "Unknown stage" };

    const { data: lead } = await ctx.supabase
      .from("leads")
      .select("contact_id")
      .eq("id", leadId)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (!lead) return { ok: false, error: "This lead no longer exists. Refresh the page." };
    if (lead.contact_id) return { ok: false, error: "Converted leads can't change status" };

    if (stage.kind === "won") {
      const { error } = await ctx.supabase.rpc("convert_lead", { p_lead: leadId });
      if (error) return { ok: false, error: dbError(error) };
      const { error: e2 } = await ctx.supabase.from("leads").update({ stage_id: stageId }).eq("id", leadId);
      if (e2) return { ok: false, error: dbError(e2) };
      return { ok: true, message: `Converted to ${ctx.project.contact_label.toLowerCase()}` };
    }

    let followUpAt: string | null | undefined;
    if (stage.kind === "lost") followUpAt = null;
    else if (followUp === null) followUpAt = null;
    else if (followUp !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(followUp)) return { ok: false, error: "Invalid follow-up date" };
      followUpAt = zonedToUtc(followUp, ctx.tz).toISOString();
    }

    const { error } = await ctx.supabase
      .from("leads")
      .update({ stage_id: stageId, ...(followUpAt !== undefined ? { follow_up_at: followUpAt } : {}) })
      .eq("id", leadId)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };

    let taskNote = "";
    if (taskTitle && followUpAt) {
      taskNote = (await addFollowUpTask(ctx, taskTitle, followUpAt, leadId)) ? " and task added" : ", but the task couldn't be added";
    }

    if (cancelAppointments) {
      const { data: cancelled, error: e2 } = await ctx.supabase
        .from("appointments")
        .update({ status: "cancelled" })
        .eq("project_id", ctx.project.id)
        .eq("lead_id", leadId)
        .in("status", ACTIVE_APPOINTMENT)
        .gte("scheduled_at", new Date().toISOString())
        .select("id");
      if (e2) return { ok: false, error: dbError(e2) };
      if (cancelled.length) {
        await logActivity(ctx, leadId, "appointment", cancelled.length === 1 ? "Appointment marked cancelled" : `${cancelled.length} appointments marked cancelled`);
        return { ok: true, message: `Moved to ${stage.name}, appointment cancelled` };
      }
    }
    return { ok: true, message: `Moved to ${stage.name}${taskNote}` };
  });
}

export async function setFollowUp(slug: string, leadId: string, wall: string | null, task?: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const taskTitle = task?.trim();
    if (task !== undefined && (!taskTitle || !wall)) return { ok: false, error: "Add a task for the follow-up" };
    const followUp = wall ? zonedToUtc(wall, ctx.tz).toISOString() : null;
    const { error } = await ctx.supabase.from("leads").update({ follow_up_at: followUp }).eq("id", leadId);
    if (error) return { ok: false, error: dbError(error) };
    if (taskTitle && followUp) {
      const added = await addFollowUpTask(ctx, taskTitle, followUp, leadId);
      return { ok: true, message: added ? "Follow-up scheduled and task added" : "Follow-up scheduled, but the task couldn't be added" };
    }
    return { ok: true, message: followUp ? "Follow-up scheduled" : "Follow-up cleared" };
  });
}

export async function deleteLead(slug: string, leadId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const { data: lead, error: findError } = await ctx.supabase
      .from("leads")
      .select("contact_id")
      .eq("id", leadId)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (findError) return { ok: false, error: dbError(findError) };
    if (!lead) return { ok: false, error: "This lead no longer exists. Refresh the page." };

    const { error: apptError } = lead.contact_id
      ? await ctx.supabase.from("appointments").update({ contact_id: lead.contact_id }).eq("project_id", ctx.project.id).eq("lead_id", leadId).is("contact_id", null)
      : await ctx.supabase.from("appointments").delete().eq("project_id", ctx.project.id).eq("lead_id", leadId).is("contact_id", null);
    if (apptError) return { ok: false, error: dbError(apptError) };

    const { error } = await ctx.supabase.from("leads").delete().eq("id", leadId).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Lead deleted" };
  });
}

export async function addLeadNote(slug: string, leadId: string, body: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    if (!body.trim()) return { ok: false, error: "Write something first" };
    await logActivity(ctx, leadId, "note", body.trim());
    return { ok: true, message: "Note added" };
  });
}

export async function logRepeatEnquiry(slug: string, leadId: string, body: string, sourceId: string | null) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { stages, sources } = await getLookups(slug);
    const { data: lead } = await ctx.supabase
      .from("leads")
      .select("stage_id, contact_id, enquiry_count")
      .eq("id", leadId)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (!lead) return { ok: false, error: "This lead no longer exists. Refresh the page." };
    if (lead.contact_id) return { ok: false, error: "This lead is already converted" };

    const source = sources.find((s) => s.id === sourceId);
    const reopen = stages.find((s) => s.id === lead.stage_id)?.kind === "lost";
    const firstOpen = stages.find((s) => s.kind === "open");

    const { error } = await ctx.supabase
      .from("leads")
      .update({
        enquiry_count: lead.enquiry_count + 1,
        last_enquiry_at: new Date().toISOString(),
        ...(source ? { source_id: source.id } : {}),
        ...(reopen && firstOpen ? { stage_id: firstOpen.id } : {}),
      })
      .eq("id", leadId)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };

    const text = body.trim().slice(0, 2000);
    await logActivity(ctx, leadId, "enquiry", `Repeat enquiry${source ? ` from ${source.name}` : ""}${text ? `: ${text}` : ""}`);
    return { ok: true, message: reopen && firstOpen ? `Enquiry logged, lead reopened as ${firstOpen.name}` : "Enquiry logged" };
  });
}

export async function deleteRepeatEnquiry(slug: string, activityId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const { data: activity } = await ctx.supabase
      .from("lead_activities")
      .select("lead_id, type")
      .eq("id", activityId)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (!activity || activity.type !== "enquiry") {
      return { ok: false, error: "This enquiry no longer exists. Refresh the page." };
    }

    const { error } = await ctx.supabase.from("lead_activities").delete().eq("id", activityId).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };

    const [{ data: lead }, { data: latest }] = await Promise.all([
      ctx.supabase.from("leads").select("enquiry_count, created_at").eq("id", activity.lead_id).maybeSingle(),
      ctx.supabase
        .from("lead_activities")
        .select("created_at")
        .eq("lead_id", activity.lead_id)
        .eq("type", "enquiry")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (lead) {
      const { error: updateError } = await ctx.supabase
        .from("leads")
        .update({
          enquiry_count: Math.max(1, lead.enquiry_count - 1),
          last_enquiry_at: latest?.created_at ?? lead.created_at,
        })
        .eq("id", activity.lead_id)
        .eq("project_id", ctx.project.id);
      if (updateError) return { ok: false, error: dbError(updateError) };
    }
    return { ok: true, message: "Repeat enquiry deleted" };
  });
}

export async function convertLead(slug: string, leadId: string) {
  return run<{ contactId: string }>(async () => {
    const ctx = await authorizeProject(slug);
    const { data, error } = await ctx.supabase.rpc("convert_lead", { p_lead: leadId });
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, data: { contactId: data as string }, message: `Converted to ${ctx.project.contact_label.toLowerCase()}` };
  });
}

export async function createTask(slug: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const title = str(formData.get("title"));
    const due = wallToIso(formData.get("due_at"), ctx.tz);
    if (!title) return { ok: false, error: "Give the task a title" };
    if (!due) return { ok: false, error: "Pick a due date" };
    const { error } = await ctx.supabase.from("tasks").insert({
      project_id: ctx.project.id,
      title,
      notes: str(formData.get("notes")),
      due_at: due,
      lead_id: idOrNull(formData.get("lead_id")),
      assigned_to: idOrNull(formData.get("assigned_to")) ?? ctx.user.id,
      created_by: ctx.user.id,
    });
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Task added" };
  });
}

export async function toggleTask(slug: string, taskId: string, done: boolean) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { error } = await ctx.supabase
      .from("tasks")
      .update({ completed_at: done ? new Date().toISOString() : null })
      .eq("id", taskId)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: done ? "Task completed" : "Task reopened" };
  });
}

export async function deleteTask(slug: string, taskId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { data, error } = await ctx.supabase
      .from("tasks")
      .delete()
      .eq("id", taskId)
      .eq("project_id", ctx.project.id)
      .select("id");
    if (error) return { ok: false, error: dbError(error) };
    if (!data.length) {
      return {
        ok: false,
        error: ctx.canDelete
          ? "This task no longer exists. Refresh the page."
          : "You can only delete tasks on leads assigned to you.",
      };
    }
    return { ok: true, message: "Task deleted" };
  });
}

export async function createAppointment(slug: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const leadId = idOrNull(formData.get("lead_id"));
    const contactId = idOrNull(formData.get("contact_id"));
    const when = wallToIso(formData.get("scheduled_at"), ctx.tz);
    if (!leadId && !contactId) return { ok: false, error: "Pick who the appointment is for" };
    if (!when) return { ok: false, error: "Pick a date and time" };

    const { error } = await ctx.supabase.from("appointments").insert({
      project_id: ctx.project.id,
      lead_id: leadId,
      contact_id: contactId,
      scheduled_at: when,
      duration_minutes: Number(formData.get("duration_minutes")) || 30,
      branch_id: idOrNull(formData.get("branch_id")),
      service_id: idOrNull(formData.get("service_id")),
      assigned_to: idOrNull(formData.get("assigned_to")),
      notes: str(formData.get("notes")),
      created_by: ctx.user.id,
    });
    if (error) return { ok: false, error: dbError(error) };

    if (leadId) {
      await logActivity(ctx, leadId, "appointment", `Appointment booked for ${formData.get("scheduled_at")?.toString().replace("T", " ")}`);
      await moveLeadToStageLike(ctx, leadId, "appointment");
      await ctx.supabase
        .from("leads")
        .update({ follow_up_at: null })
        .eq("id", leadId)
        .eq("project_id", ctx.project.id)
        .lte("follow_up_at", when);
    }
    return { ok: true, message: "Appointment booked" };
  });
}

export async function updateAppointmentStatus(slug: string, appointmentId: string, status: AppointmentStatus) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { data, error } = await ctx.supabase
      .from("appointments")
      .update({ status })
      .eq("id", appointmentId)
      .eq("project_id", ctx.project.id)
      .select("lead_id")
      .single();
    if (error) return { ok: false, error: dbError(error) };

    if (data.lead_id) {
      await logActivity(ctx, data.lead_id, "appointment", `Appointment marked ${status.replace("_", " ")}`);
      if (status === "no_show") await moveLeadToStageLike(ctx, data.lead_id, "no show");
    }
    return { ok: true, message: "Status updated" };
  });
}

export async function rescheduleAppointment(slug: string, appointmentId: string, wall: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { error } = await ctx.supabase
      .from("appointments")
      .update({ scheduled_at: zonedToUtc(wall, ctx.tz).toISOString(), status: "rescheduled" })
      .eq("id", appointmentId)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Appointment rescheduled" };
  });
}

export async function deleteAppointment(slug: string, appointmentId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const { error } = await ctx.supabase.from("appointments").delete().eq("id", appointmentId).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Appointment deleted" };
  });
}

export async function createCallLog(slug: string, formData: FormData) {
  return run<{ id: string }>(async () => {
    const ctx = await authorizeProject(slug);
    const phone = str(formData.get("phone"));
    if (!phone) return { ok: false, error: "Phone number is required" };

    const key = phone.replace(/\D/g, "").slice(-10);
    const leadId = idOrNull(formData.get("lead_id"));
    const leads = ctx.supabase.from("leads").select("id, name").eq("project_id", ctx.project.id);
    const [{ data: lead }, { data: contact }] = await Promise.all([
      leadId
        ? leads.eq("id", leadId).maybeSingle()
        : leads.eq("phone_key", key).order("last_enquiry_at", { ascending: false }).limit(1).maybeSingle(),
      ctx.supabase.from("contacts").select("id, name").eq("project_id", ctx.project.id).eq("phone_key", key).limit(1).maybeSingle(),
    ]);
    if (leadId && !lead) return { ok: false, error: "This lead no longer exists. Refresh the page." };

    const minutes = Number(formData.get("minutes")) || 0;
    const seconds = Number(formData.get("seconds")) || 0;
    const direction = str(formData.get("direction"));
    if (direction !== "incoming" && direction !== "outgoing") return { ok: false, error: "Pick the call type" };
    const status = str(formData.get("status"));
    if (status !== "answered" && status !== "missed" && status !== "busy" && status !== "failed") {
      return { ok: false, error: "Pick the call status" };
    }
    const remarks = str(formData.get("remarks"))?.slice(0, 2000) ?? null;
    const answered = status === "answered";
    const recordingPath = answered ? str(formData.get("recording_path")) : null;
    if (recordingPath && !new RegExp(`^${ctx.project.id}/[\\w-]+\\.[a-z0-9]{1,5}$`).test(recordingPath)) {
      return { ok: false, error: "Invalid recording file" };
    }
    const recordingUrl = answered ? str(formData.get("recording_url")) : null;
    if (recordingUrl && !/^https?:\/\//i.test(recordingUrl)) return { ok: false, error: "Recording link must start with http:// or https://" };
    const nextFollowUp = wallToIso(formData.get("next_follow_up_at"), ctx.tz);
    const taskTitle = nextFollowUp ? str(formData.get("task_title"))?.slice(0, 200) : null;
    if (nextFollowUp && !taskTitle) return { ok: false, error: "Add a task for the follow-up" };
    const contactName = str(formData.get("contact_name")) ?? contact?.name ?? lead?.name ?? null;
    const { data: created, error } = await ctx.supabase.from("call_logs").insert({
      project_id: ctx.project.id,
      phone,
      contact_name: contactName,
      lead_id: lead?.id ?? null,
      contact_id: contact?.id ?? null,
      direction,
      status,
      handled_by: str(formData.get("handled_by")),
      branch_id: idOrNull(formData.get("branch_id")),
      duration_seconds: minutes * 60 + seconds,
      recording_url: recordingUrl,
      recording_path: recordingPath,
      remarks,
      called_at: wallToIso(formData.get("called_at"), ctx.tz) ?? new Date().toISOString(),
      created_by: ctx.user.id,
    }).select("id").single();
    if (error) return { ok: false, error: dbError(error) };
    if (lead) {
      const label = `${status === "answered" ? "Call" : `Call (${status})`} logged`;
      await logActivity(ctx, lead.id, "call", remarks ? `${label}: ${remarks}` : label);
      if (nextFollowUp) {
        await ctx.supabase.from("leads").update({ follow_up_at: nextFollowUp }).eq("id", lead.id);
      } else if (answered) {
        await ctx.supabase
          .from("leads")
          .update({ follow_up_at: null })
          .eq("id", lead.id)
          .lte("follow_up_at", new Date().toISOString());
      }
    }
    if (taskTitle && nextFollowUp) {
      const added = await addFollowUpTask(
        ctx,
        taskTitle,
        nextFollowUp,
        lead?.id ?? null,
        lead ? null : `Follow-up on call with ${contactName ? `${contactName} (${phone})` : phone}`,
      );
      if (!added) return { ok: true, data: { id: created.id }, message: "Call logged, but the task couldn't be added" };
      return { ok: true, data: { id: created.id }, message: "Call logged and task added" };
    }
    return { ok: true, data: { id: created.id }, message: "Call logged" };
  });
}

export async function createLeadFromCall(slug: string, callId: string) {
  return run<{ id: string }>(async () => {
    const ctx = await authorizeProject(slug);
    const { data: call, error } = await ctx.supabase
      .from("call_logs")
      .select("id, phone, phone_key, contact_name, branch_id")
      .eq("id", callId)
      .eq("project_id", ctx.project.id)
      .single();
    if (error) return { ok: false, error: dbError(error) };

    const { data, error: e2 } = await ctx.supabase.rpc("capture_lead", {
      p_project: ctx.project.id,
      p_name: call.contact_name || `Inbound Call - ${call.phone}`,
      p_phone: call.phone,
      p_source: "Inbound Call",
      p_branch_id: call.branch_id,
    });
    if (e2) return { ok: false, error: dbError(e2) };
    const lead = data as { id: string; repeat: boolean };
    if (lead.repeat && ctx.isAgent && !(await canSeeLead(ctx, lead.id))) {
      return { ok: true, message: REPEAT_ON_OTHERS_LEAD };
    }
    await ctx.supabase.from("call_logs").update({ lead_id: lead.id }).eq("id", callId);
    if (call.phone_key && call.phone_key.length >= 7) {
      await ctx.supabase
        .from("call_logs")
        .update({ lead_id: lead.id })
        .eq("project_id", ctx.project.id)
        .eq("phone_key", call.phone_key)
        .is("lead_id", null);
    }
    return { ok: true, data: { id: lead.id }, message: lead.repeat ? "Linked to existing lead" : "Lead created" };
  });
}

export async function deleteCallLog(slug: string, callId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const { data: call, error } = await ctx.supabase
      .from("call_logs")
      .delete()
      .eq("id", callId)
      .eq("project_id", ctx.project.id)
      .select("recording_path")
      .maybeSingle();
    if (error) return { ok: false, error: dbError(error) };
    if (call?.recording_path) await ctx.supabase.storage.from(RECORDINGS_BUCKET).remove([call.recording_path]);
    return { ok: true, message: "Call log deleted" };
  });
}

function contactFields(ctx: Ctx, formData: FormData) {
  return {
    name: str(formData.get("name")),
    phone: str(formData.get("phone")),
    email: str(formData.get("email")),
    branch_id: idOrNull(formData.get("branch_id")),
    service_id: idOrNull(formData.get("service_id")),
    source_id: idOrNull(formData.get("source_id")),
    assigned_to: ctx.isAgent ? ctx.user.id : idOrNull(formData.get("assigned_to")),
    notes: str(formData.get("notes")),
  };
}

export async function createContact(slug: string, formData: FormData) {
  return run<{ id: string }>(async () => {
    const ctx = await authorizeProject(slug);
    const fields = contactFields(ctx, formData);
    if (!fields.name) return { ok: false, error: "Name is required" };
    const { data, error } = await ctx.supabase
      .from("contacts")
      .insert({ project_id: ctx.project.id, ...fields })
      .select("id")
      .single();
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, data: { id: data.id }, message: "Saved" };
  });
}

export async function updateContact(slug: string, contactId: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    const { assigned_to, ...rest } = contactFields(ctx, formData);
    const fields = ctx.isAgent ? rest : { ...rest, assigned_to };
    if (!fields.name) return { ok: false, error: "Name is required" };
    const { error } = await ctx.supabase.from("contacts").update(fields).eq("id", contactId).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Saved" };
  });
}

export async function deleteContact(slug: string, contactId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    const { error: apptError } = await ctx.supabase
      .from("appointments")
      .delete()
      .eq("project_id", ctx.project.id)
      .eq("contact_id", contactId)
      .is("lead_id", null);
    if (apptError) return { ok: false, error: dbError(apptError) };
    const { error } = await ctx.supabase.from("contacts").delete().eq("id", contactId).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Deleted" };
  });
}
