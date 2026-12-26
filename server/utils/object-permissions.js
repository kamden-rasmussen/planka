/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure object permission rules (pages, sheets, ...) (mirrored by client/src/utils/object-permissions.js).
//
// The effective permissions of a user on a page are the union, over the page and all of its
// ancestors, of the owner rights (when the user owns that page) and of the user's grant on it.
// Instance admins and project managers have every right. `isOwner` means the user owns the page
// or one of its ancestors, so has owner rights on it.

const MAX_DEPTH = 1000;

const makeEmptyPermissions = () => ({
  canRead: false,
  canComment: false,
  canWrite: false,
  canDelete: false,
  canManage: false,
  isOwner: false,
});

const getGrantRights = (grant) => ({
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
const getObjectPath = (pageId, pageById) => {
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

// Whether the root page of `path` is filed under a board the user is a member of. Only meaningful
// when the instance setting `the per-type board-reader setting (e.g. boardMembersCanReadPages)` is on: callers pass `boardIds` (the ids of
// the user's boards) only then.
const isBoardReader = (path, boardIds) => {
  const root = path[path.length - 1];

  return !!(root && root.boardId && boardIds && boardIds.includes(root.boardId));
};

// Whether the root page of `path` lets the members of its board edit it (`boardMembersCanWrite`)
// and the user is one of them. `memberBoardIds` - ids of the boards the user is a member of.
const isBoardWriter = (path, memberBoardIds) => {
  const root = path[path.length - 1];

  return !!(
    root &&
    root.boardMembersCanWrite &&
    root.boardId &&
    memberBoardIds &&
    memberBoardIds.includes(root.boardId)
  );
};

// `path` - the page followed by its ancestors.
// `grantByObjectId` - the grants of the user, by page id.
// `isOverride` - whether the user is an instance admin or a manager of the page's project.
// `boardIds` - ids of the boards the user is a member of, when board members can read pages.
// `memberBoardIds` - ids of the boards the user is a member of (for `boardMembersCanWrite`).
const computePermissions = ({
  path,
  userId,
  grantByObjectId = {},
  isOverride = false,
  boardIds = null,
  memberBoardIds = null,
}) => {
  const permissions = makeEmptyPermissions();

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
    permissions.canRead = true;
    permissions.canComment = true;
    permissions.canWrite = true;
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

// Ids of the users who can read the last page of `path` through ownership or grants (admins and
// project managers not included). `boardMemberUserIdsByBoardId` is given when board members can
// read pages or can edit some; `isBoardReadEnabled` tells whether they can read all of them
// (else only the members of the board of a root page with `boardMembersCanWrite` can).
const getReaderUserIds = (
  path,
  grantsByObjectId,
  boardMemberUserIdsByBoardId = null,
  isBoardReadEnabled = true,
) => {
  const userIds = new Set();

  path.forEach((page) => {
    if (page.ownerUserId) {
      userIds.add(page.ownerUserId);
    }

    (grantsByObjectId[page.id] || []).forEach((grant) => {
      if (getGrantRights(grant).canRead) {
        userIds.add(grant.userId);
      }
    });
  });

  const root = path[path.length - 1];

  if (
    root &&
    root.boardId &&
    boardMemberUserIdsByBoardId &&
    (isBoardReadEnabled || root.boardMembersCanWrite)
  ) {
    (boardMemberUserIdsByBoardId[root.boardId] || []).forEach((userId) => userIds.add(userId));
  }

  return userIds;
};

module.exports = {
  isBoardReader,
  isBoardWriter,
  makeEmptyPermissions,
  getGrantRights,
  getObjectPath,
  computePermissions,
  getReaderUserIds,
};
