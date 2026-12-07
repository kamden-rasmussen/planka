/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Admins and project managers of the project can create sheets, manage sheet permissions
// and have editor access to every sheet of the project.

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
    if (inputs.user.role === User.Roles.ADMIN) {
      return true;
    }

    return sails.helpers.users.isProjectManager(inputs.user.id, inputs.projectId);
  },
};
