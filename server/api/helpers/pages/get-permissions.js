/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// TEMPORARY SHIM (pages v2 contract §0): maps the v1 root-membership access to the v2
// permissions shape. The real implementation (owner, grants, inheritance) replaces this file.

module.exports = {
  inputs: {
    page: {
      type: 'ref',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { page, user } = inputs;

    const access = await sails.helpers.pages.getAccess(page, user);
    const canManage = await sails.helpers.pages.isManager(user, page.projectId);

    const isEditor = access === Page.Accesses.EDITOR;

    return {
      canRead: !!access,
      canWrite: isEditor,
      canDelete: isEditor,
      canManage,
      isOwner: false,
    };
  },
};
