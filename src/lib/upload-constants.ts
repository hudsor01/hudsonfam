// Phase 43 (UPL-01, D-05, D-08, D-09): shared upload limits and UI-SPEC copy.
// Pure and client-safe: imported by the upload route and the upload form.

export const MAX_FILE_SIZE = 4 * 1024 * 1024;

/** Multipart slack for the Content-Length precheck. */
export const MAX_REQUEST_OVERHEAD = 64 * 1024;

export type UploadLimitCode = "daily_limit" | "burst_limit";

/** Burst rule (D-09): at most UPLOAD_BURST_MAX uploads per rolling window. The copy says "per minute", so the window is one minute. */
export const UPLOAD_BURST_MAX = 30;
export const UPLOAD_BURST_WINDOW_MS = 60_000;
/** Daily cap (D-08), America/Chicago calendar day; owner exempt. */
export const UPLOAD_DAILY_MAX = 300;

// Limit numbers in the copy come from the constants above so the UI text can
// never drift from the enforced limit (IN-04).
export const UPLOAD_COPY = {
  tooLarge: "Too large to upload. Try a smaller photo.",
  unreadable:
    "Couldn't read this file. It may be damaged or not a supported photo.",
  heic: "Couldn't read this iPhone photo. Try exporting it as JPEG.",
  dailyLimit: `Daily upload limit reached (${UPLOAD_DAILY_MAX}). Try again tomorrow.`,
  burstLimit: `Too many uploads at once (${UPLOAD_BURST_MAX} per minute max). Wait a minute, then retry.`,
  burstPause: `Pausing a minute (${UPLOAD_BURST_MAX} uploads per minute max)...`,
  invalidFields: "Couldn't upload this photo. Check its details, then try again.",
  network: "Network error. Check your connection and retry.",
  server: "Server error. Try again in a moment.",
} as const;
