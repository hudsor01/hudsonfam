// Phase 43 (UPL-04, D-06, D-07): pure, no imports.
// takenAt is the camera's wall-clock time (EXIF DateTimeOriginal, tag 0x9003)
// with no timezone conversion; OffsetTimeOriginal is ignored. The wall-clock
// components are stored as a UTC-labelled Date in the tz-less takenAt column.
// Any future display MUST format with timeZone: 'UTC'. Photos without a camera
// date keep takenAt null (D-07). Closes WR-04.

const TAKEN_AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const EXIF_RE = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const DAY_MS = 86_400_000;

/** Server validator: strict wall-clock string -> UTC-labelled Date, else null. */
export function parseTakenAt(
  raw: string | null | undefined,
  now: Date,
): Date | null {
  if (typeof raw !== "string" || !TAKEN_AT_RE.test(raw)) return null;
  const d = new Date(raw + "Z");
  if (Number.isNaN(d.getTime())) return null;
  if (d.toISOString().slice(0, 19) !== raw) return null;
  if (d.getTime() < Date.UTC(1900, 0, 1)) return null;
  if (d.getTime() > now.getTime() + DAY_MS) return null;
  return d;
}

/** Client helper: EXIF "YYYY:MM:DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS" or null. */
export function exifDateToTakenAt(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = EXIF_RE.exec(raw.replace(/[\0\s]+$/, "").trimStart());
  if (!m || m[1] === "0000") return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
}
