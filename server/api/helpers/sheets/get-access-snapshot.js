/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Who can read which sheet of a project, at this moment: the sheets, their grants and, by sheet id,
// the Set of ids of the users who can read it (admins and project managers included). Taken
// before and after a change to fan out the access changes (see broadcastAccessChanges).

const { getObjectPath, getReaderUserIds } = require('../../../utils/object-permissions');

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
    const sheets = await Sheet.qm.getByProjectId(inputs.projectId);
    const grants = await SheetPermission.qm.getBySheetIds(sails.helpers.utils.mapRecords(sheets));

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

    if (isBoardReadEnabled) {
      const boardIds = _.uniq(sheets.map((sheet) => sheet.boardId).filter(Boolean));
      const boardMemberships = await BoardMembership.qm.getByBoardIds(boardIds);

      boardMemberUserIdsByBoardId = {};
      boardMemberships.forEach((boardMembership) => {
        (
          boardMemberUserIdsByBoardId[boardMembership.boardId] ||
          (boardMemberUserIdsByBoardId[boardMembership.boardId] = [])
        ).push(boardMembership.userId);
      });
    }

    const sheetById = _.keyBy(sheets, 'id');
    const grantsBySheetId = _.groupBy(grants, 'sheetId');

    const readerUserIdsBySheetId = {};

    sheets.forEach((sheet) => {
      const readerUserIds = getReaderUserIds(
        getObjectPath(sheet.id, sheetById),
        grantsBySheetId,
        boardMemberUserIdsByBoardId,
      );
      overrideUserIds.forEach((userId) => readerUserIds.add(userId));

      readerUserIdsBySheetId[sheet.id] = readerUserIds;
    });

    return {
      sheetById,
      grantsBySheetId,
      readerUserIdsBySheetId,
    };
  },
};
