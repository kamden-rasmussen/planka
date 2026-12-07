/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Resolves to { sheet, project } of the sheet. Sheets are flat: there is no ancestor chain.

module.exports = {
  inputs: {
    id: {
      type: 'string',
      required: true,
    },
  },

  exits: {
    pathNotFound: {},
  },

  async fn(inputs) {
    const sheet = await Sheet.qm.getOneById(inputs.id);

    if (!sheet) {
      throw 'pathNotFound';
    }

    const project = await Project.qm.getOneById(sheet.projectId);

    if (!project) {
      throw {
        pathNotFound: {
          sheet,
        },
      };
    }

    return {
      sheet,
      project,
    };
  },
};
