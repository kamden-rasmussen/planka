/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Compares two access snapshots of a project (see getAccessSnapshot) taken around a change of
// ownership, grants or nesting. Users who lost read access to sheets get `sheetDelete` for them
// (deepest first); users who gained it get `sheetCreate` (top-down), followed by
// `sheetPermissionCreate` for the grants on those sheets. Sheets missing from either snapshot
// (created or deleted by the change) are left to the caller. The requesting socket is not
// excluded, as the actor's own access may change too.

module.exports = {
  inputs: {
    before: {
      type: 'ref',
      required: true,
    },
    after: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { before, after } = inputs;

    const lostSheetIdsByUserId = {};
    const gainedSheetIdsByUserId = {};

    Object.keys(after.sheetById).forEach((sheetId) => {
      if (!before.sheetById[sheetId]) {
        return;
      }

      const prevReaderUserIds = before.readerUserIdsBySheetId[sheetId];
      const readerUserIds = after.readerUserIdsBySheetId[sheetId];

      prevReaderUserIds.forEach((userId) => {
        if (!readerUserIds.has(userId)) {
          (lostSheetIdsByUserId[userId] || (lostSheetIdsByUserId[userId] = [])).push(sheetId);
        }
      });

      readerUserIds.forEach((userId) => {
        if (!prevReaderUserIds.has(userId)) {
          (gainedSheetIdsByUserId[userId] || (gainedSheetIdsByUserId[userId] = [])).push(sheetId);
        }
      });
    });

    // Co-editing rooms are separate from the user rooms
    await sails.helpers.sheetCollab.removeReaders(lostSheetIdsByUserId);

    const userIds = _.union(Object.keys(lostSheetIdsByUserId), Object.keys(gainedSheetIdsByUserId));

    if (userIds.length === 0) {
      return;
    }

    const gainedGrants = _.flatMap(
      _.uniq(_.flatten(Object.values(gainedSheetIdsByUserId))),
      (sheetId) => after.grantsBySheetId[sheetId] || [],
    );

    const grantUsers = await User.qm.getByIds(
      _.uniq(sails.helpers.utils.mapRecords(gainedGrants, 'userId')),
    );

    const grantUserById = _.keyBy(grantUsers, 'id');

    // eslint-disable-next-line no-restricted-syntax
    for (const userId of userIds) {
      const lostSheets = (lostSheetIdsByUserId[userId] || []).map(
        (sheetId) => before.sheetById[sheetId],
      );

      const gainedSheets = (gainedSheetIdsByUserId[userId] || []).map(
        (sheetId) => after.sheetById[sheetId],
      );

      const messages = [
        ...lostSheets.map((sheet) => ({
          event: 'sheetDelete',
          data: {
            item: sheet,
          },
        })),
        ...gainedSheets.map((sheet) => ({
          event: 'sheetCreate',
          data: {
            item: sheet,
          },
        })),
        ..._.flatMap(gainedSheets, (sheet) => after.grantsBySheetId[sheet.id] || []).map(
          (grant) => ({
            event: 'sheetPermissionCreate',
            data: {
              item: grant,
              included: {
                users: grantUserById[grant.userId]
                  ? [sails.helpers.users.presentOne(grantUserById[grant.userId], {})]
                  : [],
              },
            },
          }),
        ),
      ];

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.sheets.broadcast.with({
        messages,
        userIds: [userId],
      });
    }
  },
};
