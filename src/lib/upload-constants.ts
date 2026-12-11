// Phase 43 (UPL-01, D-05, D-08, D-09): shared upload limits and UI-SPEC copy.
// Pure and client-safe: imported by the upload route and the upload form.

export const MAX_FILE_SIZE = 4 * 1024 * 1024;

/** Multipart slack for the Content-Length precheck. */
export const MAX_REQUEST_OVERHEAD = 64 * 1024;

export type UploadLimitCode = "daily_limit" | "burst_limit";

export const UPLOAD_COPY = {
  tooLarge: "Too large to upload. Try a smaller photo.",
  unreadable:
    "Couldn't read this file. It may be damaged or not a supported photo.",
  heic: "Couldn't read this iPhone photo. Try exporting it as JPEG.",
  dailyLimit: "Daily upload limit reached (300). Try again tomorrow.",
  burstLimit:
    "Too many uploads at once (30 per minute max). Wait a minute, then retry.",
  burstPause: "Pausing a minute (30 uploads per minute max)...",
  network: "Network error. Check your connection and retry.",
  server: "Server error. Try again in a moment.",
} as const;
