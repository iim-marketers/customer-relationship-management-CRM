import { z } from "zod";
import type { MemberRole } from "@/lib/types";

export const USERNAME_PATTERN = /^[a-z0-9_-]{3,30}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be 30 characters or fewer")
  .regex(USERNAME_PATTERN, "Use only letters, numbers, underscores and hyphens");

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer`);

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm_password: z.string() })
  .refine((d) => d.password === d.confirm_password, { path: ["confirm_password"], message: "Passwords don't match" });

export const changePasswordSchema = z
  .object({ current_password: z.string().min(1, "Enter your current password"), password: passwordSchema, confirm_password: z.string() })
  .refine((d) => d.password === d.confirm_password, { path: ["confirm_password"], message: "Passwords don't match" })
  .refine((d) => d.password !== d.current_password, { path: ["password"], message: "Your new password must be different from your current one." });

export const canChangeOwnPassword = (role: MemberRole) => role !== "agent";

const ROLE_RANK: Record<MemberRole, number> = { owner: 3, admin: 2, manager: 1, agent: 0 };

export function canSetPasswordFor(viewer: MemberRole, target: MemberRole) {
  if (viewer === "owner") return true;
  return viewer !== "agent" && ROLE_RANK[target] < ROLE_RANK[viewer];
}

export const AGENT_PASSWORD_NOTICE = "Agents can't change their own password. Ask your CRM admin or owner to set a new one for you.";

export const emailSchema = z.email("Enter a valid email").trim().toLowerCase();

export const OTP_LENGTH = 6;

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: "" };
  if (pw.length < PASSWORD_MIN) return { score: 0, label: "Too short" };
  const extras = [pw.length >= 12, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const score = Math.min(4, 1 + extras.filter(Boolean).length) as 1 | 2 | 3 | 4;
  return { score, label: ["Too short", "Weak", "Fair", "Good", "Strong"][score] };
}

export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
