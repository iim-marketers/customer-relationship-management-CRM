/* eslint-disable @typescript-eslint/no-unused-expressions -- terse `cond ? ok() : fail()` assertions */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";

const db = new PGlite({ extensions: { pgcrypto } });
const ok = (m) => console.log("  ✓", m);
const fail = (m) => { console.error("  ✗", m); process.exitCode = 1; };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant all on storage.objects to authenticated;
`);
for (const f of readdirSync("supabase/migrations").sort()) {
  await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  ok(`applied ${f}`);
}
await db.exec(`grant all on all tables in schema public to authenticated, service_role; grant select on all tables in schema public to anon;`);

const asUser = async (uid, sql, params) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false); select set_config('request.jwt.claim.role', 'authenticated', false);`);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role;`); }
};

const { rows: [alice] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('alice@x.com', '{"full_name":"Alice","project_name":"Adyant Ayurveda","contact_label":"Patients"}') returning id`);
const { rows: [bob] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('bob@y.com', '{"full_name":"Bob","project_name":"Adyant Ayurveda"}') returning id`);
const { rows: projects } = await db.query(`select slug, contact_label from projects order by created_at`);
projects.length === 2 && projects[0].slug === "adyant-ayurveda" && projects[1].slug.startsWith("adyant-ayurveda-") ? ok(`signup created projects ${projects.map(p=>p.slug).join(", ")}`) : fail(JSON.stringify(projects));

const pa = (await db.query(`select id from projects where created_by=$1`, [alice.id])).rows[0].id;

const { rows: [carol] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('carol@z.com', '{"full_name":"Carol","username":"Carol_1"}') returning id`);
const cu = (await db.query(`select username from profiles where id=$1`, [carol.id])).rows[0].username;
cu === "carol_1" ? ok("signup stores lowercased username") : fail("username: " + cu);
(await db.query(`select username from profiles where id=$1`, [alice.id])).rows[0].username === null ? ok("username is optional") : fail("username should be null");
try { await db.query(`insert into auth.users (email, raw_user_meta_data) values ('dup@z.com', '{"username":"carol_1"}')`); fail("duplicate username allowed"); } catch { ok("duplicate username rejected"); }
try { await db.query(`update profiles set username='no spaces!' where id=$1`, [carol.id]); fail("bad username allowed"); } catch { ok("username format enforced"); }

const byName = (await db.query(`select * from find_auth_user(null, 'CAROL_1')`)).rows[0];
const byMail = (await db.query(`select * from find_auth_user('Carol@Z.com')`)).rows[0];
byName?.email === "carol@z.com" && byMail?.id === carol.id ? ok("find_auth_user by username and email") : fail(JSON.stringify([byName, byMail]));
await asUser(carol.id, `update profiles set email='alice@x.com' where id=$1`, [carol.id]);
(await db.query(`select * from find_auth_user('alice@x.com')`)).rows[0]?.id === alice.id ? ok("find_auth_user ignores edited profile emails") : fail("lookup spoofable");
try { await asUser(alice.id, `select * from find_auth_user('carol@z.com')`); fail("users can call find_auth_user"); } catch { ok("find_auth_user is server-only"); }

await db.query(`insert into password_reset_codes (user_id, code_hash, expires_at) values ($1, 'x', now() + interval '10 minutes')`, [alice.id]);
const leaked = await asUser(alice.id, `select count(*)::int n from password_reset_codes`);
leaked.rows[0].n === 0 ? ok("password_reset_codes hidden from users (RLS)") : fail("reset codes readable by users");

const seen = await asUser(alice.id, `select id from projects`);
seen.rows.length === 1 && seen.rows[0].id === pa ? ok("alice sees only her project") : fail("isolation broken: " + JSON.stringify(seen.rows));
const st = await asUser(bob.id, `select count(*)::int n from lead_stages where project_id=$1`, [pa]);
st.rows[0].n === 0 ? ok("bob can't read alice's stages") : fail("stages leak");

const r1 = await asUser(alice.id, `select capture_lead($1, 'Raksha', '+91 97439 17025', null, 'Meta Ads', 'Massage') as r`, [pa]);
const r2 = await asUser(alice.id, `select capture_lead($1, 'Raksha again', '9743917025', null, 'Website') as r`, [pa]);
r2.rows[0].r.repeat && r2.rows[0].r.id === r1.rows[0].r.id ? ok("repeat enquiry detected by phone") : fail(JSON.stringify([r1.rows, r2.rows]));
try { await asUser(bob.id, `select capture_lead($1, 'Hacker', '1234567890')`, [pa]); fail("bob captured into alice's project"); } catch { ok("capture_lead rejects non-members"); }

const leadId = r1.rows[0].r.id;
await asUser(alice.id, `update leads set stage_id = (select id from lead_stages where project_id=$1 and name='Attempting Contact') where id=$2`, [pa, leadId]);
const contactId = (await asUser(alice.id, `select convert_lead($1) as c`, [leadId])).rows[0].c;
const acts = await asUser(alice.id, `select type, body from lead_activities where lead_id=$1 order by created_at`, [leadId]);
acts.rows.filter(a => a.type === "stage_change").length === 2 ? ok("stage changes logged: " + acts.rows.map(a=>a.body).join(" | ")) : fail(JSON.stringify(acts.rows));
contactId ? ok("lead converted to contact") : fail("convert failed");

const ds = (await asUser(alice.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
ds.total_leads === 1 && ds.converted === 1 && ds.stages.length === 8 ? ok("dashboard_stats") : fail(JSON.stringify(ds));
const rs = (await asUser(alice.id, `select report_stats($1) as s`, [pa])).rows[0].s;
rs.sources.length >= 1 && rs.daily.length === 1 ? ok("report_stats") : fail(JSON.stringify(rs));
const leak = (await asUser(bob.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
leak.total_leads === 0 ? ok("stats obey RLS for outsiders") : fail("stats leak");

try { await asUser(alice.id, `update project_members set role='agent' where project_id=$1 and user_id=$2`, [pa, alice.id]); fail("last owner demoted"); } catch { ok("last owner protected"); }
const sec = await asUser(bob.id, `select count(*)::int n from project_secrets where project_id=$1`, [pa]);
sec.rows[0].n === 0 ? ok("secrets hidden from outsiders") : fail("secret leak");

const { rows: [frank] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('frank@z.com', '{"full_name":"Frank","project_name":"Second Clinic"}') returning id`);
(await db.query(`select count(*)::int n from projects where slug='second-clinic'`)).rows[0].n === 1 ? ok("signup creates a second project") : fail("second project missing");
await asUser(frank.id, `delete from projects where slug='second-clinic'`);
(await db.query(`select count(*)::int n from projects where slug='second-clinic'`)).rows[0].n === 0 ? ok("owner can delete project (cascade passes owner guard)") : fail("delete failed");
await db.query(`delete from auth.users where id=$1`, [bob.id]);
ok("deleting a user cascades cleanly");

const br = await db.query(`select * from get_project_branding('adyant-ayurveda')`);
br.rows[0]?.name === "Adyant Ayurveda" ? ok("public branding lookup") : fail("branding");
const seed = readFileSync("supabase/seed-demo.sql", "utf8").replaceAll("'your-project-slug'", "'adyant-ayurveda'");
await db.exec(seed);
const counts = (await db.query(`select (select count(*) from leads)::int l, (select count(*) from contacts)::int c,
  (select count(*) from appointments)::int a, (select count(*) from call_logs)::int k, (select count(*) from tasks)::int t`)).rows[0];
counts.l > 100 && counts.c > 0 && counts.a > 0 && counts.k > 0 ? ok(`demo seed: ${JSON.stringify(counts)}`) : fail("seed " + JSON.stringify(counts));
const after = (await asUser(alice.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
after.total_leads > 100 ? ok(`dashboard after seed: ${after.total_leads} leads, ${after.converted} converted, ${after.no_show} no-shows`) : fail("stats after seed");

const integ = (await asUser(alice.id, `insert into lead_integrations (project_id, kind, name, source) values ($1, 'google_ads', 'Search', 'Google Ads') returning id, public_id, secret`, [pa])).rows[0];
integ?.public_id?.length === 24 && integ.secret.length === 48 ? ok("admin creates integration with generated ids") : fail("integration insert " + JSON.stringify(integ));
const peek = await asUser(carol.id, `select count(*)::int n from lead_integrations where project_id=$1`, [pa]);
peek.rows[0].n === 0 ? ok("integrations hidden from non-members (RLS)") : fail("integration secret leaks");
try { await db.query(`insert into lead_integrations (project_id, kind, name) values ($1, 'zapier', 'x')`, [pa]); fail("unknown integration kind allowed"); } catch { ok("integration kind enforced"); }
const someLead = (await db.query(`select id from leads where project_id=$1 limit 1`, [pa])).rows[0].id;
await db.query(`insert into lead_integration_events (integration_id, project_id, is_test) values ($1, $2, true)`, [integ.id, pa]);
await db.query(`insert into lead_integration_events (integration_id, project_id, external_id, lead_id) values ($1, $2, 'g-1', $3)`, [integ.id, pa, someLead]);
const stats = (await db.query(`select lead_count, last_lead_at, last_test_at from lead_integrations where id=$1`, [integ.id])).rows[0];
stats.lead_count === 1 && stats.last_lead_at && stats.last_test_at ? ok("integration stats trigger counts leads and tests") : fail("stats " + JSON.stringify(stats));
try { await db.query(`insert into lead_integration_events (integration_id, project_id, external_id, lead_id) values ($1, $2, 'g-1', $3)`, [integ.id, pa, someLead]); fail("duplicate external lead id allowed"); } catch { ok("duplicate external lead ids rejected"); }

const metaInteg = (await asUser(alice.id, `insert into lead_integrations (project_id, kind, name, source) values ($1, 'meta_ads', 'Clinic page', 'Meta Ads') returning id`, [pa])).rows[0];
await db.query(`insert into meta_pages (integration_id, page_id, page_name, access_token) values ($1, '1001', 'Clinic', 'cipher')`, [metaInteg.id]);
await db.query(`insert into meta_pending_leads (leadgen_id, integration_id) values ('5001', $1)`, [metaInteg.id]);
await db.exec(`revoke all on meta_pages, meta_pending_leads from anon, authenticated; grant select (integration_id, page_id, page_name, needs_reconnect, connected_at) on meta_pages to authenticated; grant select on meta_pending_leads to authenticated;`);
(await asUser(alice.id, `select page_name from meta_pages`)).rows.length === 1 && (await asUser(alice.id, `select leadgen_id from meta_pending_leads`)).rows.length === 1 ? ok("admin sees their Meta page and waiting leads") : fail("admin can't read Meta page");
(await asUser(bob.id, `select page_name from meta_pages`)).rows.length === 0 && (await asUser(bob.id, `select leadgen_id from meta_pending_leads`)).rows.length === 0 ? ok("Meta pages hidden from other projects") : fail("Meta page leaks");
try { await asUser(alice.id, `select access_token from meta_pages`); fail("Meta token readable by admins"); } catch { ok("Meta token is server-only"); }
try { await asUser(alice.id, `update meta_pages set page_id='1002'`); fail("admin can edit Meta page"); } catch { ok("Meta pages are server-write only"); }
try { await db.query(`insert into meta_pages (integration_id, page_id, page_name, access_token) values ($1, '1001', 'Dup', 'x')`, [integ.id]); fail("one Page linked twice"); } catch { ok("a Page links to one connection only"); }
await db.query(`delete from lead_integrations where id=$1`, [metaInteg.id]);
(await db.query(`select (select count(*) from meta_pages)::int + (select count(*) from meta_pending_leads)::int n`)).rows[0].n === 0 ? ok("deleting a connection removes its Meta data") : fail("Meta data left behind");

const { rows: [dave] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('dave@z.com', '{"full_name":"Dave"}') returning id`);
const { rows: [erin] } = await db.query(`insert into auth.users (email, raw_user_meta_data) values ('erin@z.com', '{"full_name":"Erin"}') returning id`);
await db.query(`insert into project_members (project_id, user_id, role) values ($1, $2, 'agent'), ($1, $3, 'agent'), ($1, $4, 'manager')`, [pa, carol.id, dave.id, erin.id]);
const [carolLead, daveLead, openLead] = (await db.query(`select id from leads where project_id=$1 order by created_at limit 3`, [pa])).rows.map((r) => r.id);
await db.query(`update leads set assigned_to=$1 where id=$2`, [carol.id, carolLead]);
await db.query(`update leads set assigned_to=$1 where id=$2`, [dave.id, daveLead]);
await db.query(`update leads set assigned_to=null where id=$1`, [openLead]);
const totalLeads = (await db.query(`select count(*)::int n from leads where project_id=$1`, [pa])).rows[0].n;

const carolSees = (await asUser(carol.id, `select id from leads`)).rows.map((r) => r.id);
carolSees.length === 1 && carolSees[0] === carolLead ? ok("agent sees only leads assigned to them") : fail("agent sees " + carolSees.length + " leads");
(await asUser(erin.id, `select count(*)::int n from leads`)).rows[0].n === totalLeads ? ok("manager sees every lead") : fail("manager scoped");
(await asUser(alice.id, `select count(*)::int n from leads`)).rows[0].n === totalLeads ? ok("owner sees every lead") : fail("owner scoped");

const hijack = await asUser(carol.id, `update leads set notes='mine now' where id=$1 returning id`, [daveLead]);
hijack.rows.length === 0 ? ok("agent can't edit another agent's lead") : fail("agent edited another agent's lead");
const grab = await asUser(carol.id, `update leads set assigned_to=$1 where id=$2 returning id`, [carol.id, openLead]);
grab.rows.length === 0 ? ok("agent can't claim an unassigned lead") : fail("agent claimed an unassigned lead");
try { await asUser(carol.id, `update leads set assigned_to=$1 where id=$2`, [dave.id, carolLead]); fail("agent reassigned their lead"); } catch { ok("agent can't reassign their lead"); }
(await asUser(carol.id, `update leads set notes='called' where id=$1 returning id`, [carolLead])).rows.length === 1 ? ok("agent can edit their own lead") : fail("agent can't edit own lead");
try { await asUser(carol.id, `insert into leads (project_id, name, stage_id, assigned_to) values ($1, 'X', (select id from lead_stages where project_id=$1 limit 1), $2)`, [pa, dave.id]); fail("agent inserted a lead for someone else"); } catch { ok("agent can't insert leads for someone else"); }

const cap = (await asUser(carol.id, `select capture_lead($1, 'Walk-in', '9000000001', null, null, null, null, $2) as r`, [pa, dave.id])).rows[0].r;
(await db.query(`select assigned_to from leads where id=$1`, [cap.id])).rows[0].assigned_to === carol.id ? ok("capture_lead assigns agent-created leads to the agent") : fail("capture_lead let agent assign elsewhere");
const capM = (await asUser(erin.id, `select capture_lead($1, 'Referral', '9000000002', null, null, null, null, $2) as r`, [pa, dave.id])).rows[0].r;
(await db.query(`select assigned_to from leads where id=$1`, [capM.id])).rows[0].assigned_to === dave.id ? ok("manager can assign leads to agents") : fail("manager assignment ignored");

await db.query(`insert into lead_activities (project_id, lead_id, body) values ($1, $2, 'dave note'), ($1, $3, 'carol note')`, [pa, daveLead, carolLead]);
const actLeads = new Set((await asUser(carol.id, `select lead_id from lead_activities`)).rows.map((r) => r.lead_id));
!actLeads.has(daveLead) && actLeads.has(carolLead) ? ok("agent sees activity only on their leads") : fail("activity leak");
try { await asUser(carol.id, `insert into lead_activities (project_id, lead_id, body) values ($1, $2, 'x')`, [pa, daveLead]); fail("agent noted another's lead"); } catch { ok("agent can't add notes to another's lead"); }

await db.query(`insert into appointments (project_id, lead_id, scheduled_at) values ($1, $2, now()), ($1, $3, now())`, [pa, daveLead, carolLead]);
await db.query(`insert into tasks (project_id, lead_id, title, due_at) values ($1, $2, 't', now()), ($1, null, 'general', now())`, [pa, daveLead]);
const apptLeak = (await asUser(carol.id, `select count(*)::int n from appointments where lead_id=$1`, [daveLead])).rows[0].n;
const taskLeak = (await asUser(carol.id, `select count(*)::int n from tasks where lead_id=$1`, [daveLead])).rows[0].n;
const general = (await asUser(carol.id, `select count(*)::int n from tasks where lead_id is null and title='general'`)).rows[0].n;
apptLeak === 0 && taskLeak === 0 && general === 1 ? ok("appointments and tasks follow lead access; unlinked tasks stay shared") : fail(JSON.stringify({ apptLeak, taskLeak, general }));

const { rows: [carolTask, daveTask, sharedTask] } = await db.query(
  `insert into tasks (project_id, lead_id, title, due_at) values ($1, $2, 'carol t', now()), ($1, $3, 'dave t', now()), ($1, null, 'shared t', now()) returning id`,
  [pa, carolLead, daveLead],
);
(await asUser(carol.id, `delete from tasks where id=$1 returning id`, [carolTask.id])).rows.length === 1 ? ok("agent can delete tasks on their own lead") : fail("agent can't delete own lead's task");
(await asUser(carol.id, `delete from tasks where id=$1 returning id`, [daveTask.id])).rows.length === 0 ? ok("agent can't delete tasks on another's lead") : fail("agent deleted another's lead task");
(await asUser(carol.id, `delete from tasks where id=$1 returning id`, [sharedTask.id])).rows.length === 0 ? ok("agent can't delete unlinked tasks") : fail("agent deleted an unlinked task");
(await asUser(erin.id, `delete from tasks where id = any($1) returning id`, [[daveTask.id, sharedTask.id]])).rows.length === 2 ? ok("manager can delete any task") : fail("manager task delete");

const { rows: [call] } = await db.query(`insert into call_logs (project_id, phone, created_by) values ($1, '9111111111', $2) returning id`, [pa, carol.id]);
try { await asUser(carol.id, `update call_logs set lead_id=$1 where id=$2`, [daveLead, call.id]); fail("agent linked a call to another's lead"); } catch { ok("agent can't link calls to another's lead"); }

const carolStats = (await asUser(carol.id, `select dashboard_stats($1) as s`, [pa])).rows[0].s;
carolStats.total_leads === 2 ? ok("agent dashboard counts only their leads") : fail("agent dashboard " + carolStats.total_leads);

const { rows: [carolC, daveC, openC] } = await db.query(
  `insert into contacts (project_id, name, phone, assigned_to) values ($1, 'Carol cust', '9222222221', $2), ($1, 'Dave cust', '9222222222', $3), ($1, 'Open cust', '9222222223', null) returning id`,
  [pa, carol.id, dave.id],
);
const custSeen = (await asUser(carol.id, `select id from contacts`)).rows.map((r) => r.id);
custSeen.length >= 1 && custSeen.includes(carolC.id) && !custSeen.includes(daveC.id) && !custSeen.includes(openC.id) ? ok("agent sees only customers assigned to them") : fail("customer leak " + custSeen.length);
(await asUser(erin.id, `select count(*)::int n from contacts where id = any($1)`, [[carolC.id, daveC.id, openC.id]])).rows[0].n === 3 ? ok("manager sees every customer") : fail("manager customers scoped");
(await asUser(carol.id, `update contacts set notes='x' where id=$1 returning id`, [daveC.id])).rows.length === 0 ? ok("agent can't edit another's customer") : fail("agent edited another's customer");
try { await asUser(carol.id, `update contacts set assigned_to=$1 where id=$2`, [dave.id, carolC.id]); fail("agent reassigned customer"); } catch { ok("agent can't reassign their customer"); }
try { await asUser(carol.id, `insert into contacts (project_id, name, assigned_to) values ($1, 'x', $2)`, [pa, dave.id]); fail("agent created customer for someone else"); } catch { ok("agent can't create customers for someone else"); }

const conv = (await asUser(carol.id, `select convert_lead($1) as c`, [cap.id])).rows[0].c;
(await db.query(`select assigned_to from contacts where id=$1`, [conv])).rows[0].assigned_to === carol.id ? ok("agent converts own lead into their own customer") : fail("converted customer not assigned to agent");
try { await asUser(carol.id, `select convert_lead($1)`, [daveLead]); fail("agent converted another's lead"); } catch { ok("agent can't convert another's lead"); }
const dupLead = (await asUser(carol.id, `select capture_lead($1, 'Same person', '9222222222') as r`, [pa])).rows[0].r.id;
(await asUser(carol.id, `select convert_lead($1) as c`, [dupLead])).rows[0].c === daveC.id ? ok("converting reuses an existing customer with the same phone") : fail("duplicate customer created");

await db.query(`insert into appointments (project_id, contact_id, scheduled_at) values ($1, $2, now()), ($1, $3, now())`, [pa, carolC.id, daveC.id]);
const apptC = (await asUser(carol.id, `select contact_id from appointments where lead_id is null and contact_id = any($1)`, [[carolC.id, daveC.id]])).rows.map((r) => r.contact_id);
apptC.length === 1 && apptC[0] === carolC.id ? ok("customer appointments follow customer access") : fail("appointment leak " + JSON.stringify(apptC));

const { rows: calls } = await db.query(
  `insert into call_logs (project_id, phone, lead_id, contact_id, created_by, recording_path) values
    ($1, '9333333331', null, null, $2, $6 || '/carol-own.mp3'),
    ($1, '9333333332', null, null, $3, $6 || '/dave-own.mp3'),
    ($1, '9333333333', null, $4, $3, null),
    ($1, '9333333334', $5, null, $2, null)
   returning id`,
  [pa, carol.id, dave.id, carolC.id, daveLead, String(pa)],
);
const callSeen = new Set((await asUser(carol.id, `select id from call_logs where id = any($1)`, [calls.map((c) => c.id)])).rows.map((r) => r.id));
callSeen.has(calls[0].id) && !callSeen.has(calls[1].id) && callSeen.has(calls[2].id) && !callSeen.has(calls[3].id)
  ? ok("agent sees own unlinked calls and calls on their leads/customers only")
  : fail("call scoping " + JSON.stringify([...callSeen]));
(await asUser(erin.id, `select count(*)::int n from call_logs where id = any($1)`, [calls.map((c) => c.id)])).rows[0].n === 4 ? ok("manager sees every call") : fail("manager calls scoped");
(await asUser(carol.id, `insert into call_logs (project_id, phone, created_by) values ($1, '9444444444', $2) returning id`, [pa, carol.id])).rows.length === 1 ? ok("agent can log a call to an unknown number and see it") : fail("agent call insert");

await db.query(`insert into storage.objects (bucket_id, name, owner_id) values ('call-recordings', $1 || '/carol-own.mp3', null), ('call-recordings', $1 || '/dave-own.mp3', null)`, [pa]);
const recs = (await asUser(carol.id, `select name from storage.objects where bucket_id='call-recordings'`)).rows.map((r) => r.name);
recs.length === 1 && recs[0].endsWith("carol-own.mp3") ? ok("agent can read only recordings of calls they can see") : fail("recording leak " + JSON.stringify(recs));
(await asUser(erin.id, `select count(*)::int n from storage.objects where bucket_id='call-recordings'`)).rows[0].n === 2 ? ok("manager reads every recording") : fail("manager recordings scoped");

console.log(process.exitCode ? "\nFAILED" : "\nAll schema checks passed");
