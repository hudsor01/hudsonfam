import { z } from "zod";
import { ALT_CAPTION_MAX, ALT_COPY, ALT_TEXT_MAX } from "@/lib/alt-text-config";
import { MENU_RAW_MAX } from "@/lib/menu-limits";
import { PHOTO_ID_LIST_MAX } from "@/lib/photo-limits";
import { AUTH_COPY } from "@/lib/auth-errors";
import { FIELD_TOO_LONG_MESSAGE, INVITE_EMAIL_ERROR } from "@/lib/action-result";

// Zod otherwise tests for eval on its first parse, which the site's security
// policy (next.config.ts) blocks and browsers report as an error on every form.
z.config({ jitless: true });

// 255 because the upload form sends the file's base name as the photo title.
// caption is ALT_CAPTION_MAX: upload and alt-text review share one caption limit.
export const TEXT_LIMITS = {
  title: 255,
  description: 2000,
  caption: ALT_CAPTION_MAX,
  banReason: 500,
} as const;

// ─── Collection ───────────────────────────────────────────────────────────────
export const collectionFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(TEXT_LIMITS.title, FIELD_TOO_LONG_MESSAGE),
  description: z.string().max(TEXT_LIMITS.description, FIELD_TOO_LONG_MESSAGE).optional(),
});

export type CollectionFormValues = z.infer<typeof collectionFormSchema>;

// ─── Alt text review (QUAL-09) ────────────────────────────────────────────────
const altTextField = z
  .string()
  .trim()
  .min(1, ALT_COPY.altRequired)
  .max(ALT_TEXT_MAX, ALT_COPY.altTooLong);
const altCaptionField = z.string().trim().max(ALT_CAPTION_MAX, ALT_COPY.captionTooLong);

/** Dialog form: no photo id; caption trimmed but not mapped to null (empty stays ""). */
export const altTextReviewFormSchema = z.object({
  altText: altTextField,
  caption: altCaptionField,
});

export type AltTextReviewFormValues = z.infer<typeof altTextReviewFormSchema>;

// ─── Server-side primitives (AUTHZ-07) ────────────────────────────────────────
// Shape checks only; length rules mapped to FIELD_TOO_LONG / TITLE_REQUIRED run
// in the actions using TEXT_LIMITS after the shape parse.
export const idSchema = z.string().min(1).max(64);
export const altTextReviewSchema = z.object({
  photoId: idSchema,
  altText: altTextField,
  caption: altCaptionField.transform((v) => v || null),
});
export { PHOTO_ID_LIST_MAX };
export const photoIdListSchema = z.array(idSchema).min(1).max(PHOTO_ID_LIST_MAX);
export const photoLayoutSchema = z.enum(["auto", "wide", "tall", "feature"]);
export const collectionInputSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
});
export const collectionUpdateSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  coverPhotoId: idSchema.nullable().optional(),
});
export const banReasonSchema = z.string();
// formData.get returns null for absent fields and File for file parts, so a File
// in any of these fails the parse.
export const uploadTextFieldsSchema = z.object({
  collectionId: z.string().max(64).nullable(),
  published: z.enum(["true", "false", "on"]).nullable(),
  title: z.string().max(TEXT_LIMITS.title).nullable(),
  caption: z.string().max(TEXT_LIMITS.caption).nullable(),
  takenAt: z.string().max(32).nullable(),
});
// Shape-only: elements are filtered by sanitizeMenuSlugs, never rejected here.
export const menuSlugsSchema = z.array(z.unknown()).max(MENU_RAW_MAX);
export const inviteTokenSchema = z.string().min(1).max(128);

// ─── Members / Invites ────────────────────────────────────────────────────────
// D-03: an invite is bound to one email address (copy shared with the action).
export const inviteFormSchema = z.object({
  email: z.string().trim().pipe(z.email(INVITE_EMAIL_ERROR)),
});

export type InviteFormValues = z.infer<typeof inviteFormSchema>;

// D-11: owner is never assignable through the Members UI.
export const memberRoleSchema = z.enum(["member", "admin"]);

// ─── Auth forms ───────────────────────────────────────────────────────────────
export const PASSWORD_MIN_LENGTH = 8;
/** Better Auth's default maxPasswordLength (PASSWORD_TOO_LONG above it). */
export const PASSWORD_MAX_LENGTH = 128;

// abort: true stops at the first failing check so each field yields one message.
// z.email() is the validator Better Auth runs on sign-in and password-reset
// requests, so the client accepts exactly the addresses the server accepts.
const authEmail = z
  .string()
  .trim()
  .min(1, { error: AUTH_COPY.emailRequired, abort: true })
  .pipe(z.email(AUTH_COPY.invalidEmail));

const newPassword = z
  .string()
  .min(1, { error: AUTH_COPY.passwordRequired, abort: true })
  .min(PASSWORD_MIN_LENGTH, { error: AUTH_COPY.passwordTooShort, abort: true })
  .max(PASSWORD_MAX_LENGTH, AUTH_COPY.passwordTooLong);

export const loginFormSchema = z.object({
  email: authEmail,
  password: z.string().min(1, AUTH_COPY.passwordRequired),
});
export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const signupFormSchema = z.object({
  name: z.string().trim().min(1, AUTH_COPY.nameRequired),
  password: newPassword,
});
export type SignupFormValues = z.infer<typeof signupFormSchema>;

export const forgotFormSchema = z.object({ email: authEmail });
export type ForgotFormValues = z.infer<typeof forgotFormSchema>;

export const resetFormSchema = z.object({ password: newPassword });
export type ResetFormValues = z.infer<typeof resetFormSchema>;
