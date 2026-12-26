/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Who can read which page of a project, at this moment: the pages, their grants and, by page id,
// the Set of ids of the users who can read it (admins and project managers included). Taken
// before and after a change to fan out the access changes (see broadcastAccessChanges).

const { getPagePath, getReaderUserIds } = require('../../../utils/page-permissions');

module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      required: true,
    },
    boardMembersCanReadPages: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const pages = await Page.qm.getByProjectId(inputs.projectId);
    const grants = await PagePermission.qm.getByPageIds(sails.helpers.utils.mapRecords(pages));

    const adminUserIds = await sails.helpers.users.getAllActiveIds(User.Roles.ADMIN);
    const projectManagers = await ProjectManager.qm.getByProjectId(inputs.projectId);

    const overrideUserIds = _.union(
      adminUserIds,
      sails.helpers.utils.mapRecords(projectManagers, 'userId'),
    );

    // `boardMembersCanReadPages` may be overridden to compute a snapshot for the other value of the
    // setting (see config update)
    let isBoardReadEnabled = inputs.boardMembersCanReadPages;

    if (_.isUndefined(isBoardReadEnabled)) {
      const config = await Config.qm.getOneMain();
      isBoardReadEnabled = !!(config && config.boardMembersCanReadPages);
    }

    let boardMemberUserIdsByBoardId = null;

    // Members of the board of a root page with `boardMembersCanWrite` can read it too
    const writeBoardIds = _.uniq(
      pages
        .filter((page) => !page.parentId && page.boardMembersCanWrite)
        .map((page) => page.boardId)
        .filter(Boolean),
    );

    if (isBoardReadEnabled || writeBoardIds.length > 0) {
      const boardIds = isBoardReadEnabled
        ? _.uniq(pages.map((page) => page.boardId).filter(Boolean))
        : writeBoardIds;
      const boardMemberships = await BoardMembership.qm.getByBoardIds(boardIds);

      boardMemberUserIdsByBoardId = {};
      boardMemberships.forEach((boardMembership) => {
        (
          boardMemberUserIdsByBoardId[boardMembership.boardId] ||
          (boardMemberUserIdsByBoardId[boardMembership.boardId] = [])
        ).push(boardMembership.userId);
      });
    }

    const pageById = _.keyBy(pages, 'id');
    const grantsByPageId = _.groupBy(grants, 'pageId');

    const readerUserIdsByPageId = {};

    pages.forEach((page) => {
      const readerUserIds = getReaderUserIds(
        getPagePath(page.id, pageById),
        grantsByPageId,
        boardMemberUserIdsByBoardId,
        !!isBoardReadEnabled,
      );
      overrideUserIds.forEach((userId) => readerUserIds.add(userId));

      readerUserIdsByPageId[page.id] = readerUserIds;
    });

    return {
      pageById,
      grantsByPageId,
      readerUserIdsByPageId,
    };
  },
};
