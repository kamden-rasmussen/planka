/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Resolves to { canRead, canWrite, canDelete, canManage, isOwner } of the user on the sheet: the
// owner rights and the grants on the sheet (and on the sheet it is a tab of). Instance admins and managers of the sheet's project
// have every right. When the instance setting `boardMembersCanReadPages` is on, members of the
// board the sheet is filed under can read it, and the members of that board can read, comment
// and write when the sheet has `boardMembersCanWrite`. See utils/object-permissions.js.

const { computePermissions } = require('../../../utils/object-permissions');

module.exports = {
  inputs: {
    sheet: {
      type: 'ref',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { sheet, user } = inputs;

    const isOverride = await sails.helpers.sheets.isManager(user, sheet.projectId);

    // A tab follows the sheet it belongs to
    const parent = sheet.parentId ? await Sheet.qm.getOneById(sheet.parentId) : null;
    const path = parent ? [sheet, parent] : [sheet];

    let grantByObjectId = {};
    let boardIds = null;
    let memberBoardIds = null;

    if (!isOverride) {
      boardIds = await sails.helpers.sheets.getReadableBoardIds(user.id);

      const grants = await SheetPermission.qm.getBySheetIdsAndUserId(
        sails.helpers.utils.mapRecords(path),
        user.id,
      );
      grantByObjectId = _.keyBy(grants, 'sheetId');

      // Only needed when the sheet lets the members of its board edit it
      const root = _.last(path);

      if (root.boardMembersCanWrite && root.boardId) {
        const boardMemberships = await BoardMembership.qm.getByUserId(user.id);

        memberBoardIds = sails.helpers.utils.mapRecords(boardMemberships, 'boardId');
      }
    }

    return computePermissions({
      path,
      grantByObjectId,
      isOverride,
      boardIds,
      memberBoardIds,
      userId: user.id,
    });
  },
};
