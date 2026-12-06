/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Copies the Yjs document of a page to another one (duplicate). The in-memory document is used
// when the source page is open, so that the latest edits are included.

const pageCollab = require('../../../utils/page-collab');

module.exports = {
  inputs: {
    fromId: {
      type: 'string',
      required: true,
    },
    toId: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    await pageCollab.copyState(inputs.fromId, inputs.toId);
  },
};
