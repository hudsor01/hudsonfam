import { describe, it, expect } from 'vitest';
import {
  toRole,
  actorFromSession,
  isAdminish,
  canMutateCollection,
  canPublish,
  canWriteDetails,
  canDeletePhoto,
  type Actor,
} from '@/lib/permissions';

const owner: Actor = { id: 'owner-1', role: 'owner' };
const admin: Actor = { id: 'admin-1', role: 'admin' };
const member: Actor = { id: 'member-1', role: 'member' };

const surface = { kind: 'surface', createdById: null };
const ownAlbum = { kind: 'album', createdById: 'member-1' };
const otherAlbum = { kind: 'album', createdById: 'someone-else' };
const nullAlbum = { kind: 'album', createdById: null };

describe('toRole', () => {
  it('passes owner and admin through', () => {
    expect(toRole('owner')).toBe('owner');
    expect(toRole('admin')).toBe('admin');
    expect(toRole('member')).toBe('member');
  });

  it.each([null, undefined, 'bogus', '', 42])('defaults %s to member', (raw) => {
    expect(toRole(raw)).toBe('member');
  });
});

describe('actorFromSession', () => {
  it('reads id and role from the session user', () => {
    expect(actorFromSession({ user: { id: 'u1', role: 'admin' } as { id: string } })).toEqual({
      id: 'u1',
      role: 'admin',
    });
  });

  it('defaults a missing role to member', () => {
    expect(actorFromSession({ user: { id: 'u2' } })).toEqual({ id: 'u2', role: 'member' });
  });

  it('defaults a null role to member', () => {
    expect(actorFromSession({ user: { id: 'u3', role: null } as { id: string } })).toEqual({
      id: 'u3',
      role: 'member',
    });
  });
});

describe('isAdminish', () => {
  it('is true for owner and admin, false for member', () => {
    expect(isAdminish(owner)).toBe(true);
    expect(isAdminish(admin)).toBe(true);
    expect(isAdminish(member)).toBe(false);
  });
});

describe('canMutateCollection', () => {
  it('surface collections are owner-only', () => {
    expect(canMutateCollection(owner, surface)).toBe(true);
    expect(canMutateCollection(admin, surface)).toBe(false);
    expect(canMutateCollection(member, surface)).toBe(false);
  });

  it('admins can mutate any album', () => {
    expect(canMutateCollection(admin, otherAlbum)).toBe(true);
    expect(canMutateCollection(admin, nullAlbum)).toBe(true);
  });

  it('owner can mutate any album including null createdById', () => {
    expect(canMutateCollection(owner, nullAlbum)).toBe(true);
    expect(canMutateCollection(owner, otherAlbum)).toBe(true);
  });

  it('members change no album, not even one they made: albums are public at once', () => {
    for (const album of [ownAlbum, otherAlbum, nullAlbum]) {
      expect(canMutateCollection(member, album)).toBe(false);
    }
  });
});

describe('canPublish (INVITE-01)', () => {
  it('is the owner alone', () => {
    expect([owner, admin, member].map(canPublish)).toEqual([true, false, false]);
  });
});

describe('canWriteDetails (INVITE-04)', () => {
  const waiting = { uploadedById: 'member-1', published: false };

  it('the sender writes until the photo is approved', () => {
    expect(canWriteDetails(member, waiting)).toBe(true);
    expect(canWriteDetails(member, { ...waiting, published: true })).toBe(false);
  });

  it("nobody else's photo, whatever the role; the owner always", () => {
    expect(canWriteDetails(member, { ...waiting, uploadedById: 'someone-else' })).toBe(false);
    expect(canWriteDetails(admin, waiting)).toBe(false);
    expect(canWriteDetails(owner, { ...waiting, published: true })).toBe(true);
  });
});

describe('canDeletePhoto', () => {
  it('owner and admin can delete photos; members cannot', () => {
    expect(canDeletePhoto(owner)).toBe(true);
    expect(canDeletePhoto(admin)).toBe(true);
    expect(canDeletePhoto(member)).toBe(false);
  });
});
