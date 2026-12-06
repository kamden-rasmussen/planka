/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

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
    const page = await Page.qm.getOneById(inputs.id);

    if (!page) {
      throw 'pathNotFound';
    }

    const rootPage = await sails.helpers.pages.getRoot(page).intercept('rootNotFound', () => ({
      pathNotFound: {
        page,
      },
    }));

    const project = await Project.qm.getOneById(page.projectId);

    if (!project) {
      throw {
        pathNotFound: {
          page,
          rootPage,
        },
      };
    }

    return {
      page,
      rootPage,
      project,
    };
  },
};
