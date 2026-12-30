// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// QUAL-05 guardrail: every form is TanStack Form + zod (useZodForm), never
// the other form library, and text inputs go through the shared Input so each one gets
// the label and error wiring (raw <textarea>/<select> are caught too, and each
// <form> needs its own useZodForm call). The two file pickers are raw inputs: each
// is a file control, not a text field, and has no validation of its own. The family
// tree's depth slider is the other exception: it is a view control, not a form field.
const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const ALLOWED_RAW_INPUT: Record<string, RegExp> = {
  'src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx': /type="file"/,
  'src/app/(public)/share/share-form.tsx': /type="file"/,
  'src/components/family-tree/FamilyTree.tsx': /type="range"/,
};

function walk(dir: string, accept: (name: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : walk(full, accept);
    return accept(name) ? [full] : [];
  });
}

const rel = (full: string) => path.relative(ROOT, full).split(path.sep).join('/');

// `<form` followed by whitespace or `>`: a form element, not `<form.Field>`.
const FORM_TAG = /<form[\s>]/g;
const RAW_CONTROL = /<(input|textarea|select)[\s>]/;

const tsxFiles = ['app', 'components']
  .flatMap((d) => walk(path.join(SRC, d), (n) => n.endsWith('.tsx')))
  .map((full) => ({ file: rel(full), text: readFileSync(full, 'utf8') }));

describe('forms guard (QUAL-05)', () => {
  it('finds the known form files', () => {
    const forms = tsxFiles.filter((f) => (f.text.match(FORM_TAG) ?? []).length > 0);
    expect(forms.length).toBeGreaterThanOrEqual(6);
  });

  it('every <form> element has its own useZodForm call (no second raw form in a file)', () => {
    const offenders = tsxFiles
      .map((f) => ({
        file: f.file,
        forms: (f.text.match(FORM_TAG) ?? []).length,
        zodForms: f.text.split('useZodForm(').length - 1,
      }))
      .filter((f) => f.forms > f.zodForms)
      .map((f) => `${f.file} (${f.forms} forms, ${f.zodForms} useZodForm)`);
    expect(offenders).toEqual([]);
  });

  it('no raw <input>, <textarea> or <select> outside components/ui except the upload file picker and tree depth slider', () => {
    const offenders = tsxFiles
      .filter((f) => !f.file.startsWith('src/components/ui/') && RAW_CONTROL.test(f.text))
      .filter((f) => {
        const allowed = ALLOWED_RAW_INPUT[f.file];
        if (!allowed) return true;
        if (/<(textarea|select)[\s>]/.test(f.text)) return true;
        const inputs = f.text.match(/<input[\s\S]*?\/>/g) ?? [];
        return inputs.length === 0 || inputs.some((tag) => !allowed.test(tag));
      })
      .map((f) => f.file);
    expect(offenders).toEqual([]);
  });

  it('the banned form library appears nowhere', () => {
    // Built from parts so this file does not match its own scan.
    const banned = 'react-hook' + '-form';
    const files = [
      ...walk(SRC, (n) => /\.(tsx?|mdx?)$/.test(n)),
      path.join(ROOT, 'package.json'),
    ];
    const offenders = files
      .filter((f) => readFileSync(f, 'utf8').includes(banned))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});
