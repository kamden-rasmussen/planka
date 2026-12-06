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

    // Closest first
    const ancestors = page.parentId ? await Page.qm.getAncestorsById(page.id) : [];
    const rootPage = ancestors.length > 0 ? _.last(ancestors) : page;

    if (rootPage.parentId) {
      // Broken chain of parents
      throw {
        pathNotFound: {
          page,
        },
      };
    }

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
      ancestors,
      rootPage,
      project,
    };
  },
};
