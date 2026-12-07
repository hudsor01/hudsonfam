import { describe, it, expect } from 'vitest';
import {
  toRole,
  actorFromSession,
  isAdminish,
  canMutateCollection,
  canEditPhoto,
  canAddPhotoToCollection,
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

const ownPhoto = { uploadedById: 'member-1' };
const otherPhoto = { uploadedById: 'someone-else' };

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

  it('members can mutate only albums they created', () => {
    expect(canMutateCollection(member, ownAlbum)).toBe(true);
    expect(canMutateCollection(member, otherAlbum)).toBe(false);
  });

  it('null createdById counts as owner-created for members', () => {
    expect(canMutateCollection(member, nullAlbum)).toBe(false);
  });
});

describe('canEditPhoto', () => {
  it('members can edit only their own photos', () => {
    expect(canEditPhoto(member, ownPhoto)).toBe(true);
    expect(canEditPhoto(member, otherPhoto)).toBe(false);
  });

  it('admin and owner can edit any photo', () => {
    expect(canEditPhoto(admin, otherPhoto)).toBe(true);
    expect(canEditPhoto(owner, otherPhoto)).toBe(true);
  });
});

describe('canAddPhotoToCollection', () => {
  it('member + own album + own photo is allowed', () => {
    expect(canAddPhotoToCollection(member, ownAlbum, ownPhoto)).toBe(true);
  });

  it("member + own album + other's photo is denied", () => {
    expect(canAddPhotoToCollection(member, ownAlbum, otherPhoto)).toBe(false);
  });

  it("member + other's album + own photo is denied", () => {
    expect(canAddPhotoToCollection(member, otherAlbum, ownPhoto)).toBe(false);
  });

  it('admin can add any photo to any album but not to a surface', () => {
    expect(canAddPhotoToCollection(admin, otherAlbum, otherPhoto)).toBe(true);
    expect(canAddPhotoToCollection(admin, surface, otherPhoto)).toBe(false);
  });

  it('owner can add to a surface', () => {
    expect(canAddPhotoToCollection(owner, surface, otherPhoto)).toBe(true);
  });
});

describe('canDeletePhoto', () => {
  it('owner and admin can delete photos; members cannot', () => {
    expect(canDeletePhoto(owner)).toBe(true);
    expect(canDeletePhoto(admin)).toBe(true);
    expect(canDeletePhoto(member)).toBe(false);
  });
});
