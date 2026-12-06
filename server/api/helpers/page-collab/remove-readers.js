/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Users lost read access to pages: their sockets leave the `page-doc:<id>` rooms of those pages.

const pageCollab = require('../../../utils/page-collab');

module.exports = {
  inputs: {
    // { [userId]: pageId[] }
    lostPageIdsByUserId: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    await pageCollab.removeReaders(inputs.lostPageIdsByUserId);
  },
};
