import {
  EMPTY_PAGE_PERMISSIONS,
  computePagePermissions,
  getGrantRights,
  getPagePath,
  isBoardReader,
  normalizeGrantRights,
  toggleGrantRight,
} from './page-permissions';

const ALL = {
  canRead: true,
  canComment: true,
  canWrite: true,
  canDelete: true,
  canManage: true,
};

// root (owned by 1) > child (owned by 2) > grandchild (owned by 1)
const pageById = {
  root: { id: 'root', parentId: null, ownerUserId: '1' },
  child: { id: 'child', parentId: 'root', ownerUserId: '2' },
  grandchild: { id: 'grandchild', parentId: 'child', ownerUserId: '1' },
  orphan: { id: 'orphan', parentId: 'missing', ownerUserId: '3' },
};

const compute = (pageId, userId, grants = [], isOverride = false) =>
  computePagePermissions({
    userId,
    isOverride,
    path: getPagePath(pageId, pageById),
    grantByPageId: Object.fromEntries(
      grants.filter((grant) => grant.userId === userId).map((grant) => [grant.pageId, grant]),
    ),
  });

describe('getPagePath', () => {
  test('lists the page and its ancestors, closest first', () => {
    expect(getPagePath('grandchild', pageById).map(({ id }) => id)).toEqual([
      'grandchild',
      'child',
      'root',
    ]);
  });

  test('stops at a missing ancestor', () => {
    expect(getPagePath('orphan', pageById).map(({ id }) => id)).toEqual(['orphan']);
  });

  test('stops on a cycle', () => {
    const cyclic = {
      a: { id: 'a', parentId: 'b' },
      b: { id: 'b', parentId: 'a' },
    };

    expect(getPagePath('a', cyclic).map(({ id }) => id)).toEqual(['a', 'b']);
  });
});

describe('getGrantRights', () => {
  test('implies read from any right and everything from admin', () => {
    expect(getGrantRights({ canWrite: true })).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: false,
      canManage: false,
    });

    expect(getGrantRights({ isAdmin: true })).toEqual(ALL);
    expect(getGrantRights({})).toEqual({
      canRead: false,
      canComment: false,
      canWrite: false,
      canDelete: false,
      canManage: false,
    });
  });
});

describe('computePagePermissions', () => {
  test('gives nothing without ownership or grants', () => {
    expect(compute('grandchild', '9')).toEqual(EMPTY_PAGE_PERMISSIONS);
  });

  test('gives the owner every right on the whole subtree', () => {
    expect(compute('root', '1')).toEqual({ ...ALL, isOwner: true });
    expect(compute('child', '1')).toEqual({ ...ALL, isOwner: true });
    expect(compute('child', '2')).toEqual({ ...ALL, isOwner: true });
    expect(compute('root', '2')).toEqual(EMPTY_PAGE_PERMISSIONS);
  });

  test('inherits grants down the tree but not up', () => {
    const grants = [{ pageId: 'child', userId: '5', canWrite: true }];

    expect(compute('grandchild', '5', grants)).toEqual({
      ...EMPTY_PAGE_PERMISSIONS,
      canRead: true,
      canComment: true,
      canWrite: true,
    });

    expect(compute('root', '5', grants)).toEqual(EMPTY_PAGE_PERMISSIONS);
  });

  test('unions the grants of the path', () => {
    const grants = [
      { pageId: 'root', userId: '5', canRead: true },
      { pageId: 'child', userId: '5', canDelete: true },
      { pageId: 'grandchild', userId: '6', isAdmin: true },
    ];

    expect(compute('grandchild', '5', grants)).toEqual({
      ...EMPTY_PAGE_PERMISSIONS,
      canRead: true,
      canComment: true,
      canDelete: true,
    });

    expect(compute('root', '5', grants)).toEqual({ ...EMPTY_PAGE_PERMISSIONS, canRead: true });
  });

  test('a write-only grantee cannot delete', () => {
    const grants = [{ pageId: 'root', userId: '5', canRead: true, canWrite: true }];

    expect(compute('grandchild', '5', grants).canDelete).toBe(false);
  });

  test('a page admin manages the subtree', () => {
    const grants = [{ pageId: 'child', userId: '5', isAdmin: true }];

    expect(compute('grandchild', '5', grants)).toEqual({ ...ALL, isOwner: false });
  });

  test('gives admins and project managers every right without ownership', () => {
    expect(compute('grandchild', '9', [], true)).toEqual({ ...ALL, isOwner: false });
    expect(compute('grandchild', '1', [], true)).toEqual({ ...ALL, isOwner: true });
  });
});

describe('toggleGrantRight', () => {
  const none = {
    canRead: false,
    canComment: false,
    canWrite: false,
    canDelete: false,
    isAdmin: false,
  };

  test('setting a right sets the rights it implies', () => {
    expect(toggleGrantRight(none, 'canWrite', true)).toEqual({
      ...none,
      canRead: true,
      canComment: true,
      canWrite: true,
    });

    expect(toggleGrantRight(none, 'canComment', true)).toEqual({
      ...none,
      canRead: true,
      canComment: true,
    });

    expect(toggleGrantRight(none, 'isAdmin', true)).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      isAdmin: true,
    });
  });

  test('clearing write or delete clears admin', () => {
    const admin = {
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      isAdmin: true,
    };

    expect(toggleGrantRight(admin, 'canDelete', false)).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: false,
      isAdmin: false,
    });
  });

  test('clearing comment clears write, delete and admin', () => {
    const admin = {
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      isAdmin: true,
    };

    expect(toggleGrantRight(admin, 'canComment', false)).toEqual({ ...none, canRead: true });
  });

  test('clearing read clears everything', () => {
    expect(toggleGrantRight({ canRead: true, canWrite: true }, 'canRead', false)).toEqual(none);
  });
});

describe('normalizeGrantRights', () => {
  test('applies the implications', () => {
    expect(normalizeGrantRights({ canRead: false, canDelete: true })).toEqual({
      canRead: true,
      canComment: true,
      canDelete: true,
    });

    expect(normalizeGrantRights({ canComment: true })).toEqual({
      canRead: true,
      canComment: true,
    });

    expect(normalizeGrantRights({ isAdmin: true })).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      isAdmin: true,
    });
  });
});

describe('board members can read pages', () => {
  const filed = {
    root: { id: 'root', parentId: null, ownerUserId: '1', boardId: 'b1' },
    child: { id: 'child', parentId: 'root', ownerUserId: '2', boardId: null },
    other: { id: 'other', parentId: null, ownerUserId: '1', boardId: 'b2' },
  };

  const run = (pageId, boardIds, extra = {}) =>
    computePagePermissions({
      path: getPagePath(pageId, filed),
      userId: '9',
      boardIds,
      ...extra,
    });

  test('isBoardReader checks the root page board', () => {
    expect(isBoardReader(getPagePath('child', filed), ['b1'])).toBe(true);
    expect(isBoardReader(getPagePath('child', filed), ['b2'])).toBe(false);
    expect(isBoardReader(getPagePath('child', filed), null)).toBe(false);
    expect(isBoardReader([], ['b1'])).toBe(false);
  });

  test('gives no access when the setting is off', () => {
    expect(run('root', null)).toEqual(EMPTY_PAGE_PERMISSIONS);
  });

  test('gives read only on the page and its sub-pages of the member boards', () => {
    const readOnly = { ...EMPTY_PAGE_PERMISSIONS, canRead: true };

    expect(run('root', ['b1'])).toEqual(readOnly);
    expect(run('child', ['b1'])).toEqual(readOnly);
    expect(run('other', ['b1'])).toEqual(EMPTY_PAGE_PERMISSIONS);
  });

  test('combines with grants', () => {
    const grantByPageId = { child: { canRead: true, canWrite: true } };

    expect(run('child', ['b1'], { grantByPageId })).toEqual({
      ...EMPTY_PAGE_PERMISSIONS,
      canRead: true,
      canComment: true,
      canWrite: true,
    });
    expect(run('root', ['b1'], { grantByPageId }).canWrite).toBe(false);
  });
});
