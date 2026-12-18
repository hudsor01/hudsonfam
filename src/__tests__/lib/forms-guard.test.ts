// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// QUAL-05 guardrail: every form is TanStack Form + zod (useZodForm), never
// the other form library, and text inputs go through the shared Input so each one gets
// the label and error wiring. The upload file picker is the one raw input: it
// is a file control, not a text field, and has no validation of its own.
const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const UPLOAD_FORM = 'src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx';

function walk(dir: string, accept: (name: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : walk(full, accept);
    return accept(name) ? [full] : [];
  });
}

const rel = (full: string) => path.relative(ROOT, full).split(path.sep).join('/');

const tsxFiles = ['app', 'components']
  .flatMap((d) => walk(path.join(SRC, d), (n) => n.endsWith('.tsx')))
  .map((full) => ({ file: rel(full), text: readFileSync(full, 'utf8') }));

describe('forms guard (QUAL-05)', () => {
  it('finds the known form files', () => {
    const forms = tsxFiles.filter((f) => f.text.includes('<form'));
    expect(forms.length).toBeGreaterThanOrEqual(6);
  });

  it('every file with a <form> element uses useZodForm', () => {
    const offenders = tsxFiles
      .filter((f) => f.text.includes('<form') && !f.text.includes('useZodForm('))
      .map((f) => f.file);
    expect(offenders).toEqual([]);
  });

  it('no raw <input> outside components/ui except the upload file picker', () => {
    const offenders = tsxFiles
      .filter((f) => !f.file.startsWith('src/components/ui/') && /<input[\s>]/.test(f.text))
      .filter((f) => {
        if (f.file !== UPLOAD_FORM) return true;
        const inputs = f.text.match(/<input[\s\S]*?\/>/g) ?? [];
        return inputs.length === 0 || inputs.some((tag) => !/type="file"/.test(tag));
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
