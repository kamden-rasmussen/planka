/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sends each message ({ sheetId, event, data }) to the users who can read its sheet, in order.
// Users who receive the same messages are sent them together.

module.exports = {
  inputs: {
    messages: {
      type: 'ref',
      required: true,
    },
    // By sheet id, a Set (or an array) of the ids of the users who can read the sheet
    readerUserIdsBySheetId: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const messageIndexesByUserId = {};

    inputs.messages.forEach(({ sheetId }, index) => {
      const readerUserIds = inputs.readerUserIdsBySheetId[sheetId] || [];

      readerUserIds.forEach((userId) => {
        (messageIndexesByUserId[userId] || (messageIndexesByUserId[userId] = [])).push(index);
      });
    });

    const userIdsByKey = {};

    Object.entries(messageIndexesByUserId).forEach(([userId, indexes]) => {
      const key = indexes.join(',');
      (userIdsByKey[key] || (userIdsByKey[key] = [])).push(userId);
    });

    // eslint-disable-next-line no-restricted-syntax
    for (const [key, userIds] of Object.entries(userIdsByKey)) {
      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.sheets.broadcast.with({
        userIds,
        messages: key.split(',').map((index) => _.pick(inputs.messages[index], ['event', 'data'])),
        request: inputs.request,
      });
    }
  },
};
