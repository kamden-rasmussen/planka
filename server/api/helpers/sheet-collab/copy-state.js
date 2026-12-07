/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Copies the Yjs document of a sheet to another one (duplicate). The in-memory document is used
// when the source sheet is open, so that the latest edits are included.

const sheetCollab = require('../../../utils/sheet-collab');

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
    await sheetCollab.copyState(inputs.fromId, inputs.toId);
  },
};
