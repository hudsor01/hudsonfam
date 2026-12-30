import { z } from "zod";
import { FIELD_TOO_LONG_MESSAGE } from "@/lib/action-result";
import { idSchema } from "@/lib/schemas";
import { dateProblem } from "./dates";

const short = z.string().trim().max(200, FIELD_TOO_LONG_MESSAGE);
const long = z.string().trim().max(4000, FIELD_TOO_LONG_MESSAGE);
const date = short.superRefine((v, ctx) => {
  const message = v && dateProblem(v);
  if (message) ctx.addIssue({ code: "custom", message });
});
const parent = z.union([z.literal(""), idSchema]);

// The page is public: no contact details, and no people-search sites as sources.
const CONTACT = [
  // Phone numbers: with separators, ten digits in a row, or without the area code.
  /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/,
  /(?<!\d)1?[2-9]\d{2}[2-9]\d{6}(?!\d)/,
  /(?<![\d.-])[2-9]\d{2}[-.]\d{4}(?![\d-])/,
  /[\w.+-]+@[\w-]+\.\w+/,
  // A house number and a street. A year or a day of the month in front isn't one,
  // and "Lane" or "St" must end the name: they can also begin or be a person's.
  /\b(?!(?:1[5-9]|20)\d\d )(?!\d+ (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]* \d)\d{1,5}[A-Z]? (?:[NSEW]\.? )?(?:[A-Z0-9][\w.'\u2019-]* ){1,3}(?:(?:Street|Avenue|Boulevard|Road|Drive|Parkway|Highway)\b|(?:Lane|Court|Circle|Trail|St|Ave|Blvd|Rd|Dr|Ln|Ct|Cir|Trl|Pkwy|Hwy)\b\.?(?=,|$|\n| \d))/,
];
const hasContact = (text: string) => CONTACT.some((pattern) => pattern.test(text));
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

    const contact = "Leave out phone numbers, email addresses and street addresses: this page is public.";
    for (const [key, value] of Object.entries(v)) {
      if (typeof value === "string" && hasContact(value)) issue([key], contact);
    }
    v.notes.forEach((n, i) => hasContact(n) && issue(["notes", i], contact));
    v.sources.forEach((s, i) => {
      if (hasContact(s.label)) issue(["sources", i, "label"], contact);
      if (hasContact(s.detail)) issue(["sources", i, "detail"], contact);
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
