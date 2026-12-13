// Pure module (no imports, no server-only): the Resend-hosted template contract (D-08).
// docs/email-templates/<alias>.html is the source rebuilt in the Resend editor (D-09).
// EMAIL_COLORS mirrors the globals.css :root tokens because email clients cannot
// resolve CSS variables or OKLCH; email-template-colors.test.ts pins both sides.

export const EMAIL_FROM = "The Hudson Family <hello@thehudsonfam.com>";

export type EmailKind = "verify" | "reset";

export const EMAIL_TEMPLATE_VARIABLES = ["user_name", "action_url"] as const;
export type EmailTemplateVariable = (typeof EMAIL_TEMPLATE_VARIABLES)[number];

export const EMAIL_FOOTER = "The Hudson Family · thehudsonfam.com";
export const EMAIL_FALLBACK_LINE =
  "Button not working? Copy and paste this link into your browser:";

export const EMAIL_TEMPLATES = {
  verify: {
    alias: "verify-email",
    subject: "Verify your email for The Hudson Family",
    preheader:
      "Confirm your address to finish setting up your account. This link expires in 24 hours.",
    heading: "Verify your email",
    intro:
      "Welcome to The Hudson Family. Confirm your email address to finish setting up your account.",
    buttonLabel: "Verify email",
    expiryLine: "This link expires in 24 hours.",
    safetyLine: "If you didn't create an account, you can ignore this email.",
  },
  reset: {
    alias: "reset-password",
    subject: "Reset your password for The Hudson Family",
    preheader: "Use this link to choose a new password. It expires in 1 hour.",
    heading: "Reset your password",
    intro:
      "We received a request to set a new password for your account. Choose a new one with the button below.",
    buttonLabel: "Choose new password",
    expiryLine: "This link expires in 1 hour.",
    safetyLine:
      "If you didn't ask for this, you can ignore this email. Your password won't change.",
  },
} as const satisfies Record<
  EmailKind,
  {
    alias: string;
    subject: string;
    preheader: string;
    heading: string;
    intro: string;
    buttonLabel: string;
    expiryLine: string;
    safetyLine: string;
  }
>;

export const EMAIL_COLORS = {
  background: "#faf4ea",
  card: "#fffdf8",
  border: "#eadfce",
  foreground: "#43342a",
  primary: "#c0673f",
  primaryForeground: "#fffdf8",
  mutedForeground: "#7a6a5a",
} as const;
