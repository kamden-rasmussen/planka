/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Walks `parentId` up to the root (top-level) page.

const MAX_DEPTH = 1000;

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
  },

  exits: {
    rootNotFound: {},
  },

  async fn(inputs) {
    let page = inputs.record;

    for (let depth = 0; page.parentId; depth += 1) {
      if (depth >= MAX_DEPTH) {
        throw 'rootNotFound';
      }

      // eslint-disable-next-line no-await-in-loop
      page = await Page.qm.getOneById(page.parentId);

      if (!page) {
        throw 'rootNotFound';
      }
    }

    return page;
  },
};
