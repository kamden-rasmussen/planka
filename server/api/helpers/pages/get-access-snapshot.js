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

    const pageById = _.keyBy(pages, 'id');
    const grantsByPageId = _.groupBy(grants, 'pageId');

    const readerUserIdsByPageId = {};

    pages.forEach((page) => {
      const readerUserIds = getReaderUserIds(getPagePath(page.id, pageById), grantsByPageId);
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
