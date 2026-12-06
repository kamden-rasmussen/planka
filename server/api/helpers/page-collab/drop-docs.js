/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Frees the in-memory Yjs documents of deleted pages and empties their `page-doc:<id>` rooms.

const pageCollab = require('../../../utils/page-collab');

module.exports = {
  inputs: {
    ids: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    await pageCollab.drop(inputs.ids);
  },
};
