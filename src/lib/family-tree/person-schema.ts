import { z } from "zod";
import { FIELD_TOO_LONG_MESSAGE } from "@/lib/action-result";
import { CONTACT_MESSAGE, hasContact } from "@/lib/contact-details";
import { idSchema } from "@/lib/schemas";
import { dateProblem } from "./dates";

const short = z.string().trim().max(200, FIELD_TOO_LONG_MESSAGE);
const long = z.string().trim().max(4000, FIELD_TOO_LONG_MESSAGE);
const date = short.superRefine((v, ctx) => {
  const message = v && dateProblem(v);
  if (message) ctx.addIssue({ code: "custom", message });
});
const parent = z.union([z.literal(""), idSchema]);

// No people-search sites as sources.
const PEOPLE_SEARCH =
  /spokeo|instantcheckmate|fastpeoplesearch|truepeoplesearch|beenverified|whitepages|\b411\.com|veripages/i;

const source = z
  .object({
    label: short,
    // Checked because it becomes a link: only a web address is safe there.
    url: z
      .string()
      .trim()
      .max(1000, FIELD_TOO_LONG_MESSAGE)
      .refine((v) => !v || (/^https?:\/\//i.test(v) && URL.canParse(v)), "Enter a full web address, starting with https://")
      .refine((v) => !PEOPLE_SEARCH.test(v), "People-search sites aren't used as sources."),
    detail: long,
  })
  .refine((s) => s.label || !(s.url || s.detail), { path: ["label"], message: "Give this source a title." });

export const personFormSchema = z
  .object({
    name: short.min(1, "Name is required"),
    birthName: short,
    nickname: short,
    sex: z.enum(["M", "F", "?"]),
    birth: date,
    birthPlace: short,
    death: date,
    deathPlace: short,
    burial: short,
    parentA: parent,
    parentB: parent,
    evidence: long,
    spouse: short,
    marriage: short,
    occupation: short,
    living: z.boolean(),
    notes: z.array(long).max(50),
    sources: z.array(source).max(50),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });
    if (v.living && v.death) issue(["death"], "Clear this, or turn off “Living”.");
    if (v.parentA && v.parentA === v.parentB) issue(["parentB"], "Choose two different people.");

    for (const [key, value] of Object.entries(v)) {
      if (typeof value === "string" && hasContact(value)) issue([key], CONTACT_MESSAGE);
    }
    v.notes.forEach((n, i) => hasContact(n) && issue(["notes", i], CONTACT_MESSAGE));
    v.sources.forEach((s, i) => {
      if (hasContact(s.label)) issue(["sources", i, "label"], CONTACT_MESSAGE);
      if (hasContact(s.detail)) issue(["sources", i, "detail"], CONTACT_MESSAGE);
    });
  });

export type PersonFormValues = z.infer<typeof personFormSchema>;

export const EMPTY_PERSON: PersonFormValues = {
  name: "",
  birthName: "",
  nickname: "",
  sex: "?",
  birth: "",
  birthPlace: "",
  death: "",
  deathPlace: "",
  burial: "",
  parentA: "",
  parentB: "",
  evidence: "",
  spouse: "",
  marriage: "",
  occupation: "",
  living: false,
  notes: [],
  sources: [],
};
