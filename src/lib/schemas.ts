import { z } from "zod";
import { INVITE_EMAIL_ERROR } from "@/lib/action-result";

// ─── Post ────────────────────────────────────────────────────────────────────
export const postFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  slug: z.string().min(1, "Slug is required"),
  excerpt: z.string().optional(),
  tags: z.string().optional(),
  coverImage: z.string().optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]),
});

export type PostFormValues = z.infer<typeof postFormSchema>;

// ─── Update ──────────────────────────────────────────────────────────────────
export const updateFormSchema = z.object({
  content: z.string().min(1, "Content is required"),
  visibility: z.enum(["PUBLIC", "FAMILY"]),
});

export type UpdateFormValues = z.infer<typeof updateFormSchema>;

// ─── Collection ───────────────────────────────────────────────────────────────
export const collectionFormSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().optional(),
});

export type CollectionFormValues = z.infer<typeof collectionFormSchema>;

// ─── Members / Invites ────────────────────────────────────────────────────────
// D-03: an invite is bound to one email address (copy shared with the action).
export const inviteFormSchema = z.object({
  email: z.string().trim().pipe(z.email(INVITE_EMAIL_ERROR)),
});

export type InviteFormValues = z.infer<typeof inviteFormSchema>;

// D-11: owner is never assignable through the Members UI.
export const memberRoleSchema = z.enum(["member", "admin"]);
