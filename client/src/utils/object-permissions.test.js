import {
  EMPTY_PERMISSIONS,
  computeObjectPermissions,
  getObjectPath,
  normalizeGrantRights,
  toggleGrantRight,
} from './object-permissions';
import { computePagePermissions } from './page-permissions';

// Sheets are flat (no ancestors); pages are nested
const KINDS = {
  sheet: { objects: { s1: { id: 's1', ownerUserId: '1', boardId: 'b1' } }, id: 's1' },
  page: {
    objects: {
      root: { id: 'root', parentId: null, ownerUserId: '1', boardId: 'b1' },
      leaf: { id: 'leaf', parentId: 'root', ownerUserId: '2' },
    },
    id: 'root',
  },
};

describe.each(Object.entries(KINDS))('object permissions (%s)', (kind, { objects, id }) => {
  const path = getObjectPath(id, objects);

  test('owner has everything', () => {
    expect(computeObjectPermissions({ path, userId: '1' })).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      canManage: true,
      isOwner: true,
    });
  });

  test('strangers have nothing', () => {
    expect(computeObjectPermissions({ path, userId: '9' })).toEqual(EMPTY_PERMISSIONS);
  });

  test('grants are normalized', () => {
    const result = computeObjectPermissions({
      path,
      userId: '9',
      grantByObjectId: { [id]: { isAdmin: true } },
    });

    expect(result).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      canManage: true,
      isOwner: false,
    });
  });

  test('board readers read only; overrides manage', () => {
    expect(computeObjectPermissions({ path, userId: '9', boardIds: ['b1'] })).toEqual({
      ...EMPTY_PERMISSIONS,
      canRead: true,
    });
    expect(computeObjectPermissions({ path, userId: '9', isOverride: true }).canManage).toBe(true);
  });
});

test('the page wrapper keeps the grantByPageId name', () => {
  expect(
    computePagePermissions({
      path: [{ id: 'p', ownerUserId: '1' }],
      userId: '2',
      grantByPageId: { p: { canWrite: true } },
    }),
  ).toEqual({
    ...EMPTY_PERMISSIONS,
    canRead: true,
    canComment: true,
    canWrite: true,
  });
});

test('grant helpers are exported from the shared module', () => {
  expect(normalizeGrantRights({ isAdmin: true })).toMatchObject({ canRead: true, canWrite: true });
  expect(toggleGrantRight({ canRead: true, canWrite: true }, 'canRead', false).canWrite).toBe(
    false,
  );
});

describe('board members can edit', () => {
  const root = { id: 'r', ownerUserId: '1', boardId: 'b1', boardMembersCanWrite: true };
  const child = { id: 'c', ownerUserId: '1', parentId: 'r' };
  const compute = (path, memberBoardIds) =>
    computeObjectPermissions({ path, userId: '9', memberBoardIds });

  test('gives members of the board of the root page read, comment and write on the subtree', () => {
    expect(compute([root], ['b1'])).toEqual({
      ...EMPTY_PERMISSIONS,
      canRead: true,
      canComment: true,
      canWrite: true,
    });
    expect(compute([child, root], ['b1']).canWrite).toBe(true);
  });

  test('gives nothing to other users, or when the setting is off', () => {
    expect(compute([root], ['b2'])).toEqual(EMPTY_PERMISSIONS);
    expect(compute([root], null)).toEqual(EMPTY_PERMISSIONS);
    expect(compute([{ ...root, boardMembersCanWrite: false }], ['b1'])).toEqual(EMPTY_PERMISSIONS);
    expect(compute([{ ...root, boardId: null }], ['b1'])).toEqual(EMPTY_PERMISSIONS);
  });
});

test('board members can edit a sheet through its tab', () => {
  const sheet = { id: 's', ownerUserId: '1', boardId: 'b1', boardMembersCanWrite: true };
  const tab = { id: 't', ownerUserId: '1', parentId: 's' };

  expect(
    computeObjectPermissions({ path: [tab, sheet], userId: '9', memberBoardIds: ['b1'] }).canWrite,
  ).toBe(true);
});
