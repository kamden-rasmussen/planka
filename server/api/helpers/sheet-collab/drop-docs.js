/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Frees the in-memory Yjs documents of deleted sheets and empties their `sheet-doc:<id>` rooms.

const sheetCollab = require('../../../utils/sheet-collab');

module.exports = {
  inputs: {
    ids: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    await sheetCollab.drop(inputs.ids);
  },
};
