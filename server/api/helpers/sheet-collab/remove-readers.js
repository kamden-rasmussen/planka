/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Users lost read access to sheets: their sockets leave the `sheet-doc:<id>` rooms of those sheets.

const sheetCollab = require('../../../utils/sheet-collab');

module.exports = {
  inputs: {
    // { [userId]: sheetId[] }
    lostSheetIdsByUserId: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    await sheetCollab.removeReaders(inputs.lostSheetIdsByUserId);
  },
};
