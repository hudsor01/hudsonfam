const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const YEAR = "(\\d{4})(?!\\d)";

type Day = [day: number, month: number, year: number];

/** Every full date in the text, in any of the usual ways of writing one. */
function daysIn(text: string): Day[] {
  const all = (pattern: string) => [...text.matchAll(new RegExp(`(?<![\\d/-])${pattern}`, "gi"))];
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  return [
    ...all(`${DAY} (?:of )?${MONTH},? ${YEAR}`).map((m): Day => [+m[1], month(m[2]), +m[3]]),
    ...all(`${MONTH} ${DAY},? ${YEAR}`).map((m): Day => [+m[2], month(m[1]), +m[3]]),
    ...all(`(\\d{4})-(\\d{1,2})-(\\d{1,2})(?!\\d)`).map((m): Day => [+m[3], +m[2], +m[1]]),
    // American order, unless only the other way round makes a date.
    ...all(`(\\d{1,2})[/-](\\d{1,2})[/-]${YEAR}`).map((m): Day =>
      +m[1] > 12 && +m[2] <= 12 ? [+m[1], +m[2], +m[3]] : [+m[2], +m[1], +m[3]],
    ),
  ];
}

function exists([day, month, year]: Day): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  // Before 1753 the old calendar had a leap day in every fourth year.
  const leap = year % 4 === 0 && (year < 1753 || year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** Why this can't be used as a date; null when it can. The rest of the wording is free. */
export function dateProblem(text: string): string | null {
  const numbers = text.match(/\d+/g) ?? [];
  const years = numbers.filter((n) => n.length === 4).map(Number);
  // The chart prints a year, so one has to be in there. More digits are a slip.
  if (!years.length || numbers.some((n) => n.length > 4)) {
    return "Include a four-digit year, such as “about 1984”.";
  }
  if (years.some((y) => y > new Date().getFullYear())) return "That year hasn't happened yet.";
  if (!daysIn(text).every(exists)) return "That day isn't in the calendar.";
  return null;
}

/** A birth date to the day, for someone who may well be living: the year alone is safer in public. */
export function isPrivateBirthday(birth: string, death: string, living: boolean): boolean {
  const [day] = daysIn(birth);
  if (!day) return false;
  return living || (!death.trim() && day[2] > new Date().getFullYear() - 110);
}
