// Everything the owner writes about a photo or a person is public, so contact
// details are refused wherever it is typed. Client-safe.
const CONTACT = [
  // Phone numbers: with separators, ten digits in a row, or without the area code.
  /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/,
  /(?<!\d)1?[2-9]\d{2}[2-9]\d{6}(?!\d)/,
  /(?<![\d.-])[2-9]\d{2}[-.]\d{4}(?![\d-])/,
  // One character on each side is enough, and keeps this quick on long text.
  /[\w.+-]@[\w-]+\.\w/,
  // A house number and a street. A year or a day of the month in front isn't one,
  // and "Lane" or "St" must end the name: they can also begin or be a person's.
  /\b(?!(?:1[5-9]|20)\d\d )(?!\d+ (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]* \d)\d{1,5}[A-Z]? (?:[NSEW]\.? )?(?:[A-Z0-9][\w.'\u2019-]* ){1,3}(?:(?:Street|Avenue|Boulevard|Road|Drive|Parkway|Highway)\b|(?:Lane|Court|Circle|Trail|St|Ave|Blvd|Rd|Dr|Ln|Ct|Cir|Trl|Pkwy|Hwy)\b\.?(?=,|$|\n| \d))/,
];

export const hasContact = (text: string) => CONTACT.some((pattern) => pattern.test(text));

export const CONTACT_MESSAGE =
  "Leave out phone numbers, email addresses and street addresses: this page is public.";
