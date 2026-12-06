/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Root pages of a project can be created by instance admins, project managers and members of
// any board of the project.

module.exports = {
  inputs: {
    user: {
      type: 'ref',
      required: true,
    },
    projectId: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    const isManager = await sails.helpers.pages.isManager(inputs.user, inputs.projectId);

    if (isManager) {
      return true;
    }

    const boardMemberships = await BoardMembership.qm.getByProjectIdAndUserId(
      inputs.projectId,
      inputs.user.id,
    );

    return boardMemberships.length > 0;
  },
};
