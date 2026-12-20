const { expect } = require('chai');

const {
  computePermissions,
  getObjectPath,
  getReaderUserIds,
} = require('../../utils/object-permissions');

const pagePermissions = require('../../utils/page-permissions');

const NONE = {
  canRead: false,
  canComment: false,
  canWrite: false,
  canDelete: false,
  canManage: false,
  isOwner: false,
};

// Sheets are flat objects: no parent, so the path is the object alone
const KINDS = {
  sheet: { objects: { s1: { id: 's1', ownerUserId: 'u1', boardId: 'b1' } }, id: 's1' },
  page: {
    objects: {
      root: { id: 'root', parentId: null, ownerUserId: 'u1', boardId: 'b1' },
      leaf: { id: 'leaf', parentId: 'root', ownerUserId: 'u2' },
    },
    id: 'root',
  },
};

Object.entries(KINDS).forEach(([kind, { objects, id }]) => {
  describe(`object permissions (${kind})`, () => {
    const path = getObjectPath(id, objects);

    it('gives the owner everything', () => {
      expect(computePermissions({ path, userId: 'u1' })).to.deep.equal({
        canRead: true,
        canComment: true,
        canWrite: true,
        canDelete: true,
        canManage: true,
        isOwner: true,
      });
    });

    it('gives strangers nothing', () => {
      expect(computePermissions({ path, userId: 'u9' })).to.deep.equal(NONE);
    });

    it('normalizes grants: write implies read, admin implies write and delete', () => {
      const grant = (g) => computePermissions({ path, userId: 'u9', grantByObjectId: { [id]: g } });

      expect(grant({ canWrite: true })).to.include({ canRead: true, canWrite: true });
      expect(grant({ canWrite: true }).canDelete).to.equal(false);
      expect(grant({ isAdmin: true })).to.include({
        canRead: true,
        canComment: true,
        canWrite: true,
        canDelete: true,
        canManage: true,
        isOwner: false,
      });
    });

    it('lets board members read only when boardIds is given', () => {
      expect(computePermissions({ path, userId: 'u9', boardIds: ['b1'] })).to.deep.equal({
        ...NONE,
        canRead: true,
      });
      expect(computePermissions({ path, userId: 'u9', boardIds: ['b2'] })).to.deep.equal(NONE);
      expect(computePermissions({ path, userId: 'u9', boardIds: null })).to.deep.equal(NONE);
    });

    it('gives overrides (admins, project managers) everything but ownership', () => {
      expect(computePermissions({ path, userId: 'u9', isOverride: true })).to.deep.equal({
        canRead: true,
        canComment: true,
        canWrite: true,
        canDelete: true,
        canManage: true,
        isOwner: false,
      });
    });

    it('lists the readers', () => {
      const userIds = getReaderUserIds(
        path,
        { [id]: [{ userId: 'u3', canRead: true }] },
        { b1: ['u4'] },
      );

      expect(userIds.has('u1')).to.equal(true);
      expect(userIds.has('u3')).to.equal(true);
      expect(userIds.has('u4')).to.equal(true);
    });
  });
});

describe('page permissions wrapper', () => {
  it('maps grantByPageId to the shared rules', () => {
    const page = { id: 'p', ownerUserId: 'u1' };

    expect(
      pagePermissions.computePermissions({
        path: [page],
        userId: 'u2',
        grantByPageId: { p: { canRead: true } },
      }),
    ).to.deep.equal({ ...NONE, canRead: true });
  });
});
