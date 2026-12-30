import { z } from "zod";
import { FIELD_TOO_LONG_MESSAGE } from "@/lib/action-result";
import { idSchema } from "@/lib/schemas";

const short = z.string().trim().max(200, FIELD_TOO_LONG_MESSAGE);
const long = z.string().trim().max(4000, FIELD_TOO_LONG_MESSAGE);
/** Free text, but the chart prints a year, so one has to be in there. */
const date = short.refine((v) => !v || /\d{4}/.test(v), "Include a four-digit year, such as “about 1984”.");
const parent = z.union([z.literal(""), idSchema]);

// The page is public: no contact details, and no people-search sites as sources.
const CONTACT = /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b|[\w.+-]+@[\w-]+\.\w+/;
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

    const contact = "Leave out phone numbers and email addresses: this page is public.";
    for (const [key, value] of Object.entries(v)) {
      if (typeof value === "string" && CONTACT.test(value)) issue([key], contact);
    }
    v.notes.forEach((n, i) => CONTACT.test(n) && issue(["notes", i], contact));
    v.sources.forEach((s, i) => {
      if (CONTACT.test(s.label)) issue(["sources", i, "label"], contact);
      if (CONTACT.test(s.detail)) issue(["sources", i, "detail"], contact);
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
