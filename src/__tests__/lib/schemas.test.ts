import { describe, it, expect } from 'vitest';
import {
  collectionFormSchema,
  inviteFormSchema,
  inviteTokenSchema,
  idSchema,
  memberRoleSchema,
  menuSlugsSchema,
  photoIdListSchema,
  photoLayoutSchema,
  publishedFlagSchema,
  uploadTextFieldsSchema,
} from '@/lib/schemas';
import { FIELD_TOO_LONG_MESSAGE, INVITE_EMAIL_ERROR } from '@/lib/action-result';

const NULL_FIELDS = { collectionId: null, published: null, title: null, caption: null, takenAt: null };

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
    expect(photoIdListSchema.safeParse(Array.from({ length: 2001 }, (_, i) => `id${i}`)).success).toBe(false);
    expect(photoIdListSchema.safeParse(['ok', 5]).success).toBe(false);
    expect(photoIdListSchema.safeParse(['ok']).success).toBe(true);
    expect(photoIdListSchema.safeParse(Array.from({ length: 2000 }, (_, i) => `id${i}`)).success).toBe(true);
  });

  it('photoLayoutSchema and publishedFlagSchema', () => {
    for (const l of ['auto', 'wide', 'tall', 'feature']) {
      expect(photoLayoutSchema.safeParse(l).success).toBe(true);
    }
    expect(photoLayoutSchema.safeParse('huge').success).toBe(false);
    expect(publishedFlagSchema.safeParse(true).success).toBe(true);
    expect(publishedFlagSchema.safeParse('true').success).toBe(false);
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
    expect(menuSlugsSchema.safeParse(Array.from({ length: 501 }, () => 's')).success).toBe(false);
    expect(menuSlugsSchema.safeParse(['a'.repeat(201)]).success).toBe(false);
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
