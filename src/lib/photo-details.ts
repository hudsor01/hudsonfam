import { z } from "zod";
import { FIELD_TOO_LONG_MESSAGE } from "@/lib/action-result";
import { ALT_CAPTION_MAX } from "@/lib/alt-text-config";
import { CONTACT_MESSAGE, hasContact } from "@/lib/contact-details";
import { dateProblem } from "@/lib/family-tree/dates";
import { idSchema } from "@/lib/schemas";

// What can be said about a photo. Shared by the form and the action.
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: FIELD_TOO_LONG_MESSAGE, abort: true })
    .refine((v) => !hasContact(v), CONTACT_MESSAGE);

export const photoDetailsSchema = z.object({
  caption: text(ALT_CAPTION_MAX),
  date: text(100).superRefine((v, ctx) => {
    const message = v && dateProblem(v);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
  place: text(200),
  people: z
    .array(z.object({ personId: idSchema.nullable(), name: text(200).min(1) }))
    .max(50, "That's the most people one photo can have.")
    .refine((people) => {
      const ids = people.flatMap((p) => p.personId ?? []);
      return new Set(ids).size === ids.length;
    }, "Someone is on the list twice."),
});

export type PhotoDetailsValues = z.infer<typeof photoDetailsSchema>;

const CAMERA_DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
export const cameraDay = (takenAt: Date) => CAMERA_DAY.format(takenAt);

type DetailsRow = {
  storyCaption: string | null;
  storyDate: string | null;
  storyPlace: string | null;
  takenAt: Date | null;
  caption: string | null;
  captionSuggestion: string | null;
  people: { personId: string | null; name: string }[];
};

/** Exactly what is written about the photo, with nothing filled in. */
export const writtenDetails = (row: Omit<DetailsRow, "takenAt" | "caption" | "captionSuggestion">): PhotoDetailsValues => ({
  caption: row.storyCaption ?? "",
  date: row.storyDate ?? "",
  place: row.storyPlace ?? "",
  people: row.people.map(({ personId, name }) => ({ personId, name })),
});

/** What the form starts from. The camera's date fills an empty date, for the owner to keep or change. */
export function toPhotoDetails(row: DetailsRow): {
  values: PhotoDetailsValues;
  saved: boolean;
  suggestion: string | null;
} {
  const written = writtenDetails(row);
  return {
    values: { ...written, date: written.date || (row.takenAt ? cameraDay(row.takenAt) : "") },
    saved: Boolean(row.storyCaption || row.storyDate || row.storyPlace || row.people.length),
    // Neither was written for visitors, so they are offered, never filled in.
    suggestion: row.caption || row.captionSuggestion || null,
  };
}
