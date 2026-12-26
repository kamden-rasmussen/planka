/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure object permission rules (pages, sheets, ...) (mirrors server/utils/object-permissions.js).
//
// The effective permissions of a user on a page are the union, over the page and all of its
// ancestors, of the owner rights (when the user owns that page) and of the user's grant on it.
// Instance admins and project managers have every right. `isOwner` means the user owns the page
// or one of its ancestors, so has owner rights on it.

const MAX_DEPTH = 1000;

export const EMPTY_PERMISSIONS = Object.freeze({
  canRead: false,
  canComment: false,
  canWrite: false,
  canDelete: false,
  canManage: false,
  isOwner: false,
});

export const getGrantRights = (grant) => ({
  canRead: !!(
    grant.canRead ||
    grant.canComment ||
    grant.canWrite ||
    grant.canDelete ||
    grant.isAdmin
  ),
  canComment: !!(grant.canComment || grant.canWrite || grant.canDelete || grant.isAdmin),
  canWrite: !!(grant.canWrite || grant.isAdmin),
  canDelete: !!(grant.canDelete || grant.isAdmin),
  canManage: !!grant.isAdmin,
});

// The page followed by its ancestors, closest first. Missing ancestors end the path.
export const getObjectPath = (pageId, pageById) => {
  const path = [];
  const visitedIds = new Set();

  let page = pageById[pageId];

  while (page && !visitedIds.has(page.id) && path.length < MAX_DEPTH) {
    visitedIds.add(page.id);
    path.push(page);

    page = page.parentId ? pageById[page.parentId] : null;
  }

  return path;
};

// Whether the root page of `path` is filed under a board the user is a member of. `boardIds` is
// given only when the instance setting `the per-type board-reader setting` is on.
export const isBoardReader = (path, boardIds) => {
  const root = path[path.length - 1];

  return !!(root && root.boardId && boardIds && boardIds.includes(root.boardId));
};

// Whether the root page of `path` lets the members of its board edit it (`boardMembersCanWrite`)
// and the user is one of them. `memberBoardIds`: the ids of the boards the user is a member of.
export const isBoardWriter = (path, memberBoardIds) => {
  const root = path[path.length - 1];

  return !!(
    root &&
    root.boardMembersCanWrite &&
    root.boardId &&
    memberBoardIds &&
    memberBoardIds.includes(root.boardId)
  );
};

// `path` - the page followed by its (known) ancestors.
// `grantByObjectId` - the grants of the user, by page id.
// `isOverride` - whether the user is an instance admin or a manager of the page's project.
export const computeObjectPermissions = ({
  path,
  userId,
  grantByObjectId = {},
  isOverride = false,
  boardIds = null,
  memberBoardIds = null,
}) => {
  const permissions = { ...EMPTY_PERMISSIONS };

  path.forEach((page) => {
    if (page.ownerUserId && page.ownerUserId === userId) {
      Object.assign(permissions, {
        canRead: true,
        canComment: true,
        canWrite: true,
        canDelete: true,
        canManage: true,
        isOwner: true,
      });
    }

    const grant = grantByObjectId[page.id];

    if (grant) {
      const rights = getGrantRights(grant);

      permissions.canRead = permissions.canRead || rights.canRead;
      permissions.canComment = permissions.canComment || rights.canComment;
      permissions.canWrite = permissions.canWrite || rights.canWrite;
      permissions.canDelete = permissions.canDelete || rights.canDelete;
      permissions.canManage = permissions.canManage || rights.canManage;
    }
  });

  if (isBoardReader(path, boardIds)) {
    permissions.canRead = true; // Read only
  }

  if (isBoardWriter(path, memberBoardIds)) {
    // Not delete, not manage
    Object.assign(permissions, {
      canRead: true,
      canComment: true,
      canWrite: true,
    });
  }

  if (isOverride) {
    Object.assign(permissions, {
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      canManage: true,
    });
  }

  return permissions;
};

// Normalizes the rights of a grant: write, delete and admin imply comment, comment implies read,
// admin implies write and delete (as the server stores them).
export const normalizeGrantRights = (rights) => {
  const result = { ...rights };

  if (result.isAdmin) {
    result.canWrite = true;
    result.canDelete = true;
  }

  if (result.canWrite || result.canDelete || result.isAdmin) {
    result.canComment = true;
  }

  if (result.canComment) {
    result.canRead = true;
  }

  return result;
};

// The rights of a grant after toggling one of them (keys: canRead, canComment, canWrite,
// canDelete, isAdmin). Clearing write or delete also clears admin, clearing comment also clears
// write, delete and admin, clearing read clears everything.
export const toggleGrantRight = (rights, key, value) => {
  const result = {
    canRead: !!rights.canRead,
    canComment: !!rights.canComment,
    canWrite: !!rights.canWrite,
    canDelete: !!rights.canDelete,
    isAdmin: !!rights.isAdmin,
  };

  if (value) {
    result[key] = true;
    return normalizeGrantRights(result);
  }

  if (key === 'canRead') {
    return {
      canRead: false,
      canComment: false,
      canWrite: false,
      canDelete: false,
      isAdmin: false,
    };
  }

  if (key === 'canComment') {
    return {
      ...result,
      canComment: false,
      canWrite: false,
      canDelete: false,
      isAdmin: false,
    };
  }

  result[key] = false;

  if (key === 'canWrite' || key === 'canDelete') {
    result.isAdmin = false;
  }

  return result;
};
