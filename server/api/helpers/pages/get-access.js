/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Returns 'editor' | 'viewer' | null.
// 1. Admin or project manager of the page's project -> editor.
// 2. Otherwise the role of the membership on the root page, if any.
// 3. Otherwise null (the API answers 404).

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
    rootPage: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { record, user } = inputs;

    const isManager = await sails.helpers.pages.isManager(user, record.projectId);

    if (isManager) {
      return Page.Accesses.EDITOR;
    }

    let { rootPage } = inputs;

    if (!rootPage) {
      rootPage = await sails.helpers.pages.getRoot(record).tolerate('rootNotFound', () => null);

      if (!rootPage) {
        return null;
      }
    }

    const pageMembership = await PageMembership.qm.getOneByPageIdAndUserId(rootPage.id, user.id);

    return pageMembership ? pageMembership.role : null;
  },
};
