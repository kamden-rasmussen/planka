/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Ids of the users who can read the target of the card link (see getAccess)

module.exports = {
  sync: true,

  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    access: {
      type: 'ref',
      required: true,
    },
  },

  fn(inputs) {
    const { record, access } = inputs;

    const readerUserIds = record.pageId
      ? access.readerUserIdsByPageId[record.pageId]
      : access.readerUserIdsBySheetId[record.sheetId];

    return readerUserIds || new Set();
  },
};
