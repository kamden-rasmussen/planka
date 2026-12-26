/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Resolves to { canRead, canWrite, canDelete, canManage, isOwner } of the user on the page: the
// union of the owner rights and grants on the page and all of its ancestors. Instance admins and
// managers of the page's project have every right. Members of the board a root page with
// `boardMembersCanWrite` is filed under can read, comment and write. When the instance setting
// `boardMembersCanReadPages` is on, members of the board a root page is filed under can read it. See utils/page-permissions.js.

const { computePermissions } = require('../../../utils/page-permissions');

module.exports = {
  inputs: {
    page: {
      type: 'ref',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
    // The ancestors of the page, closest first (fetched when omitted)
    ancestors: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { page, user } = inputs;

    const isOverride = await sails.helpers.pages.isManager(user, page.projectId);
    const ancestors = inputs.ancestors || (await Page.qm.getAncestorsById(page.id));
    const path = [page, ...ancestors];

    let grantByPageId = {};
    let boardIds = null;
    let memberBoardIds = null;

    if (!isOverride) {
      boardIds = await sails.helpers.pages.getReadableBoardIds(user.id);

      const grants = await PagePermission.qm.getByPageIdsAndUserId(
        sails.helpers.utils.mapRecords(path),
        user.id,
      );

      grantByPageId = _.keyBy(grants, 'pageId');

      // Only needed when the page lets the members of its board edit it
      const root = _.last(path);

      if (root.boardMembersCanWrite && root.boardId) {
        const boardMemberships = await BoardMembership.qm.getByUserId(user.id);

        memberBoardIds = sails.helpers.utils.mapRecords(boardMemberships, 'boardId');
      }
    }

    return computePermissions({
      path,
      grantByPageId,
      isOverride,
      boardIds,
      memberBoardIds,
      userId: user.id,
    });
  },
};
