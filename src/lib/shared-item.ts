import { z } from "zod";
import { FIELD_TOO_LONG_MESSAGE } from "@/lib/action-result";
import { CONTACT_MESSAGE, hasContact } from "@/lib/contact-details";
import { cameraDay, photoDetailsSchema, type PhotoDetailsValues } from "@/lib/photo-details";
import { MEMORIAL_ID } from "@/lib/family-tree/tree";
import { idSchema } from "@/lib/schemas";

// What someone sends in from /share, and what the owner decides about it. Client-safe.

export type SharedAbout = "memorial" | "family";
export type PublicMemory = { about: SharedAbout; name: string; memory: string; date: string | null; place: string | null };

export const SHARED_PHOTOS_MAX = 20;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: FIELD_TOO_LONG_MESSAGE, abort: true })
    .refine((v) => !hasContact(v), CONTACT_MESSAGE);
const name = text(100).min(1, "Please tell us your name.");
const memory = text(5000);

/** The date is free here: the owner puts it right, so nobody is turned away over it. */
export const shareFormSchema = z.object({
  about: z.enum(["memorial", "family"]),
  name,
  memory,
  who: text(500),
  date: text(100),
  place: text(200),
});
export type ShareFormValues = z.infer<typeof shareFormSchema>;

export const shareSchema = shareFormSchema.extend({ id: z.uuid() });

/** "memorial" = the In Memory page, "photos" = the Photos page, otherwise an album's id. */
export const reviewSchema = photoDetailsSchema.extend({
  name,
  memory,
  goesTo: idSchema,
  /** Photos the owner doesn't want: they go to the Trash. */
  leftOut: z.array(idSchema).max(SHARED_PHOTOS_MAX),
});
export type ReviewValues = z.infer<typeof reviewSchema>;
/** How many waiting photos the owner sees, and can approve, at once. */
export const WAITING_SHOWN_MAX = 100;

/** Photos from signed-in relatives, each with the details the owner saw. */
export const approvedPhotosSchema = z
  .array(z.object({ id: idSchema, details: photoDetailsSchema }))
  .min(1)
  .max(WAITING_SHOWN_MAX)
  .refine((photos) => new Set(photos.map((p) => p.id)).size === photos.length);
export type ApprovedPhoto = { id: string; details: PhotoDetailsValues };

export const shownSchema = z.array(idSchema).max(SHARED_PHOTOS_MAX);

/** "Ann, Bob and Uncle Joe" as separate names. */
function splitNames(who: string): PhotoDetailsValues["people"] {
  const names = who.split(/[,;&\n]|\band\b/i).map((n) => n.trim()).filter(Boolean);
  return [...new Set(names)].slice(0, 50).map((n) => ({ personId: null, name: n.slice(0, 200) }));
}

/** What the owner's form starts from: the sender's words, ready to correct. */
export function toReview(item: {
  name: string;
  about: string;
  memory: string | null;
  who: string | null;
  date: string | null;
  place: string | null;
  photos: { takenAt: Date | null }[];
}): ReviewValues {
  const [first, ...others] = item.photos;
  const camera = first?.takenAt && others.length === 0 ? cameraDay(first.takenAt) : "";
  const people = splitNames(item.who ?? "");
  const memorial = item.about === "memorial";
  return {
    name: item.name,
    memory: item.memory ?? "",
    caption: "",
    date: item.date ?? camera,
    place: item.place ?? "",
    people:
      memorial && first && people.length === 0
        ? [{ personId: MEMORIAL_ID, name: "Richard Hudson Sr." }]
        : people,
    goesTo: memorial ? "memorial" : "photos",
    leftOut: [],
  };
}
