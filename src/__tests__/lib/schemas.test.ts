import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  forgotFormSchema,
  loginFormSchema,
  resetFormSchema,
  signupFormSchema,
  altTextReviewFormSchema,
  altTextReviewSchema,
  collectionFormSchema,
  inviteFormSchema,
  inviteTokenSchema,
  idSchema,
  memberRoleSchema,
  menuSlugsSchema,
  PHOTO_ID_LIST_MAX,
  photoIdListSchema,
  photoLayoutSchema,
  uploadTextFieldsSchema,
  TEXT_LIMITS,
} from '@/lib/schemas';
import { MENU_RAW_MAX } from '@/lib/menu-limits';
import { ALT_CAPTION_MAX, ALT_COPY } from '@/lib/alt-text-config';
import { FIELD_TOO_LONG_MESSAGE, INVITE_EMAIL_ERROR } from '@/lib/action-result';

const NULL_FIELDS = { collectionId: null, published: null, title: null, caption: null, takenAt: null };

describe('zod under the security policy', () => {
  it('never probes for eval, which the policy blocks', () => {
    expect(z.config().jitless).toBe(true);
  });
});

describe('server primitives', () => {
  it('idSchema', () => {
    expect(idSchema.safeParse('').success).toBe(false);
    expect(idSchema.safeParse('a'.repeat(65)).success).toBe(false);
    expect(idSchema.safeParse(5).success).toBe(false);
    expect(idSchema.safeParse(new File(['x'], 'x.txt')).success).toBe(false);
    expect(idSchema.safeParse('3f2b8c1e-5d4a-4b7e-9c1d-2a6f8e0b1c3d').success).toBe(true);
    expect(idSchema.safeParse('clx1234567890abcdefghijkl').success).toBe(true);
  });

  it('photoIdListSchema', () => {
    expect(photoIdListSchema.safeParse([]).success).toBe(false);
    expect(photoIdListSchema.safeParse(Array.from({ length: PHOTO_ID_LIST_MAX + 1 }, (_, i) => `id${i}`)).success).toBe(false);
    expect(photoIdListSchema.safeParse(['ok', 5]).success).toBe(false);
    expect(photoIdListSchema.safeParse(['ok']).success).toBe(true);
    expect(photoIdListSchema.safeParse(Array.from({ length: PHOTO_ID_LIST_MAX }, (_, i) => `id${i}`)).success).toBe(true);
  });

  it('photoLayoutSchema', () => {
    for (const l of ['auto', 'wide', 'tall', 'feature']) {
      expect(photoLayoutSchema.safeParse(l).success).toBe(true);
    }
    expect(photoLayoutSchema.safeParse('huge').success).toBe(false);
  });

  it('uploadTextFieldsSchema', () => {
    expect(uploadTextFieldsSchema.safeParse(NULL_FIELDS).success).toBe(true);
    expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, collectionId: '' }).success).toBe(true);
    for (const p of ['true', 'false', 'on']) {
      expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, published: p }).success).toBe(true);
    }
    expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, title: new File(['x'], 'x.txt') }).success).toBe(false);
    expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, title: 'a'.repeat(256) }).success).toBe(false);
    expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, published: 'yes' }).success).toBe(false);
    expect(uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, takenAt: 'a'.repeat(33) }).success).toBe(false);
  });

  it('menuSlugsSchema', () => {
    expect(menuSlugsSchema.safeParse('x').success).toBe(false);
    expect(menuSlugsSchema.safeParse(Array.from({ length: MENU_RAW_MAX + 1 }, () => 's')).success).toBe(false);
    expect(menuSlugsSchema.safeParse(Array.from({ length: 501 }, () => 's')).success).toBe(true);
    expect(menuSlugsSchema.safeParse(['a'.repeat(201)]).success).toBe(true);
    expect(menuSlugsSchema.safeParse(['ok']).success).toBe(true);
  });

  it('inviteTokenSchema', () => {
    expect(inviteTokenSchema.safeParse('').success).toBe(false);
    expect(inviteTokenSchema.safeParse('a'.repeat(129)).success).toBe(false);
    expect(inviteTokenSchema.safeParse('tok').success).toBe(true);
  });
});

describe('collectionFormSchema length', () => {
  it('rejects a 256-char title with the too-long copy', () => {
    const result = collectionFormSchema.safeParse({ title: 'a'.repeat(256) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(FIELD_TOO_LONG_MESSAGE);
  });

  it('rejects a 2001-char description with the too-long copy', () => {
    const result = collectionFormSchema.safeParse({ title: 'ok', description: 'a'.repeat(2001) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(FIELD_TOO_LONG_MESSAGE);
  });
});

describe('collectionFormSchema', () => {
  it('rejects a whitespace-only title', () => {
    const result = collectionFormSchema.safeParse({ title: '   ' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Title is required');
  });

  it('accepts a non-blank title', () => {
    expect(collectionFormSchema.safeParse({ title: 'Lake Trip' }).success).toBe(true);
  });
});

describe('inviteFormSchema', () => {
  it.each(['', '   ', 'not-an-email'])('rejects "%s" with the invite email copy', (email) => {
    const result = inviteFormSchema.safeParse({ email });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(INVITE_EMAIL_ERROR);
  });

  it('trims a valid email', () => {
    const result = inviteFormSchema.safeParse({ email: ' kid@example.com ' });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe('kid@example.com');
  });
});

describe('memberRoleSchema', () => {
  it.each(['member', 'admin'])('accepts %s', (role) => {
    expect(memberRoleSchema.safeParse(role).success).toBe(true);
  });

  it.each(['owner', '', 'superuser'])('rejects "%s"', (role) => {
    expect(memberRoleSchema.safeParse(role).success).toBe(false);
  });
});

describe('auth form schemas (QUAL-05, 49-04)', () => {
  const msgs = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }, key: string) =>
    r.error?.issues.filter((i) => i.path[0] === key).map((i) => i.message) ?? [];

  it('exports the constants', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
  });

  // WR-C01: Better Auth validates with z.email(); the client must agree exactly.
  it.each(['a@b.c', 'josé@example.com', 'a..b@example.com', 'a@-x.com'])(
    'rejects %s, which the server rejects',
    (email) => {
      expect(z.email().safeParse(email).success).toBe(false);
      expect(msgs(loginFormSchema.safeParse({ email, password: 'x' }), 'email')).toEqual([
        'Enter a valid email address.',
      ]);
      expect(msgs(forgotFormSchema.safeParse({ email }), 'email')).toEqual(['Enter a valid email address.']);
    },
  );

  it.each(['a@b.co', 'Kid@Example.com', 'first.last+tag@sub.example.org'])('accepts %s', (email) => {
    expect(loginFormSchema.safeParse({ email, password: 'x' }).success).toBe(true);
    expect(forgotFormSchema.safeParse({ email }).success).toBe(true);
  });

  it('login: empty yields exactly two issues', () => {
    const r = loginFormSchema.safeParse({ email: '', password: '' });
    expect(r.success).toBe(false);
    expect(r.error?.issues).toHaveLength(2);
    expect(msgs(r, 'email')).toEqual(['Enter your email address.']);
    expect(msgs(r, 'password')).toEqual(['Enter your password.']);
  });

  it('login: invalid email gives one message; trimmed email passes', () => {
    const bad = loginFormSchema.safeParse({ email: 'nope', password: 'x' });
    expect(msgs(bad, 'email')).toEqual(['Enter a valid email address.']);
    expect(loginFormSchema.safeParse({ email: '  a@b.co  ', password: 'x' }).success).toBe(true);
  });

  it('signup rules', () => {
    const ok = 'a'.repeat(8);
    expect(msgs(signupFormSchema.safeParse({ name: '  ', password: ok }), 'name')).toEqual(['Enter your name.']);
    expect(msgs(signupFormSchema.safeParse({ name: 'A', password: '' }), 'password')).toEqual(['Enter your password.']);
    expect(msgs(signupFormSchema.safeParse({ name: 'A', password: 'short' }), 'password')).toEqual(['Use at least 8 characters.']);
    expect(msgs(signupFormSchema.safeParse({ name: 'A', password: 'a'.repeat(129) }), 'password')).toEqual(['That password is too long.']);
    expect(signupFormSchema.safeParse({ name: 'A', password: 'a'.repeat(8) }).success).toBe(true);
    expect(signupFormSchema.safeParse({ name: 'A', password: 'a'.repeat(128) }).success).toBe(true);
  });

  it('forgot and reset', () => {
    expect(msgs(forgotFormSchema.safeParse({ email: '' }), 'email')).toEqual(['Enter your email address.']);
    expect(msgs(forgotFormSchema.safeParse({ email: 'x' }), 'email')).toEqual(['Enter a valid email address.']);
    expect(msgs(resetFormSchema.safeParse({ password: 'short' }), 'password')).toEqual(['Use at least 8 characters.']);
    expect(resetFormSchema.safeParse({ password: 'longenough' }).success).toBe(true);
  });
});

describe('altTextReviewSchema (QUAL-09)', () => {
  const ok = { photoId: 'p1', altText: '  a dog  ', caption: '' };

  it('trims alt text and maps an empty caption to null', () => {
    const r = altTextReviewSchema.safeParse(ok);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual({ photoId: 'p1', altText: 'a dog', caption: null });
  });

  it('keeps a trimmed caption', () => {
    const r = altTextReviewSchema.safeParse({ ...ok, caption: ' Rex ' });
    expect(r.success && r.data.caption).toBe('Rex');
  });

  it('rejects empty or whitespace alt text', () => {
    for (const altText of ['', '   ']) {
      const r = altTextReviewSchema.safeParse({ ...ok, altText });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0].message).toBe(ALT_COPY.altRequired);
    }
  });

  it('rejects alt text over the limit', () => {
    const r = altTextReviewSchema.safeParse({ ...ok, altText: 'a'.repeat(301) });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe(ALT_COPY.altTooLong);
  });

  it('rejects a caption over the limit', () => {
    const r = altTextReviewSchema.safeParse({ ...ok, caption: 'c'.repeat(ALT_CAPTION_MAX + 1) });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe(ALT_COPY.captionTooLong);
  });

  // WR-B01: a caption the upload accepted must not block an alt-text review.
  it('shares one caption limit with the upload path', () => {
    expect(TEXT_LIMITS.caption).toBe(ALT_CAPTION_MAX);
    const longest = 'c'.repeat(TEXT_LIMITS.caption);
    expect(
      uploadTextFieldsSchema.safeParse({ ...NULL_FIELDS, caption: longest }).success,
    ).toBe(true);
    expect(altTextReviewFormSchema.safeParse({ altText: 'a dog', caption: longest }).success).toBe(true);
    expect(altTextReviewSchema.safeParse({ ...ok, caption: longest }).success).toBe(true);
  });

  it('requires a valid photo id', () => {
    expect(altTextReviewSchema.safeParse({ ...ok, photoId: '' }).success).toBe(false);
  });

  it('the form schema has no photoId, trims the caption and keeps an empty one as ""', () => {
    const r = altTextReviewFormSchema.safeParse({ altText: 'a dog', caption: '' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.caption).toBe('');
    const t = altTextReviewFormSchema.safeParse({ altText: 'a dog', caption: '  Rex  ' });
    expect(t.success && t.data.caption).toBe('Rex');
  });
});
