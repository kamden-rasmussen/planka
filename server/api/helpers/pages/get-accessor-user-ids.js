/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Ids of every user who can access the given root page (and so all of its descendants):
// admins, project managers of the page's project and members of the root page.

module.exports = {
  inputs: {
    rootPage: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const adminUserIds = await sails.helpers.users.getAllActiveIds(User.Roles.ADMIN);

    const projectManagers = await ProjectManager.qm.getByProjectId(inputs.rootPage.projectId);
    const pageMemberships = await PageMembership.qm.getByPageId(inputs.rootPage.id);

    return _.union(
      adminUserIds,
      sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      sails.helpers.utils.mapRecords(pageMemberships, 'userId'),
    );
  },
};
