// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  EMAIL_COLORS,
  EMAIL_FALLBACK_LINE,
  EMAIL_FOOTER,
  EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_VARIABLES,
  type EmailKind,
} from '@/lib/email-templates';

function rootTokens(css: string): Record<string, string> {
  const block = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}

const RESERVED = [
  'first_name',
  'last_name',
  'email',
  'unsubscribe_url',
  'resend_unsubscribe_url',
  'contact',
  'this',
];

const kinds: EmailKind[] = ['verify', 'reset', 'invite'];

function loadHtml(kind: EmailKind): string {
  return readFileSync(
    path.join(process.cwd(), 'docs/email-templates', `${EMAIL_TEMPLATES[kind].alias}.html`),
    'utf8',
  );
}

describe('email template colors', () => {
  it('EMAIL_COLORS equals the globals.css :root tokens', () => {
    const t = rootTokens(readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8'));
    expect(EMAIL_COLORS).toEqual({
      background: t['background'],
      card: t['card'],
      border: t['border'],
      foreground: t['foreground'],
      primary: t['primary'],
      primaryForeground: t['primary-foreground'],
      mutedForeground: t['muted-foreground'],
    });
  });

  it.each(kinds)('%s html uses only EMAIL_COLORS hex values', (kind) => {
    const allowed = new Set<string>(Object.values(EMAIL_COLORS));
    const found = [...loadHtml(kind).matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase());
    expect(found.length).toBeGreaterThan(0);
    expect(found.filter((h) => !allowed.has(h))).toEqual([]);
  });
});

describe('email template variables', () => {
  it.each(kinds)('%s html uses exactly the agreed variables', (kind) => {
    const names = new Set(
      [...loadHtml(kind).matchAll(/\{\{\{?\s*([A-Za-z0-9_]+)\s*\}?\}\}/g)].map((m) => m[1]),
    );
    expect([...names].sort()).toEqual([...EMAIL_TEMPLATE_VARIABLES].sort());
  });

  it('variable names are valid and not reserved', () => {
    for (const v of EMAIL_TEMPLATE_VARIABLES) {
      expect(v).toMatch(/^[A-Za-z0-9_]{1,50}$/);
      expect(RESERVED).not.toContain(v.toLowerCase());
    }
  });
});

describe('email template copy and constraints', () => {
  it.each(kinds)('%s html contains the UI-SPEC copy', (kind) => {
    const html = loadHtml(kind);
    const t = EMAIL_TEMPLATES[kind];
    const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    expect(title).toBe(t.subject);
    for (const s of [
      t.preheader,
      t.heading,
      t.intro,
      t.buttonLabel,
      t.expiryLine,
      t.safetyLine,
      EMAIL_FOOTER,
      EMAIL_FALLBACK_LINE,
    ]) {
      expect(html).toContain(s);
    }
  });

  it.each(kinds)('%s html has no gradients, shadows or images', (kind) => {
    const html = loadHtml(kind);
    for (const banned of ['gradient(', 'box-shadow', '<img', 'background-image']) {
      expect(html).not.toContain(banned);
    }
  });
});
