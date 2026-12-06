/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Compares two access snapshots of a project (see getAccessSnapshot) taken around a change of
// ownership, grants or nesting. Users who lost read access to pages get `pageDelete` for them
// (deepest first); users who gained it get `pageCreate` (top-down), followed by
// `pagePermissionCreate` for the grants on those pages. Pages missing from either snapshot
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

    const lostPageIdsByUserId = {};
    const gainedPageIdsByUserId = {};

    Object.keys(after.pageById).forEach((pageId) => {
      if (!before.pageById[pageId]) {
        return;
      }

      const prevReaderUserIds = before.readerUserIdsByPageId[pageId];
      const readerUserIds = after.readerUserIdsByPageId[pageId];

      prevReaderUserIds.forEach((userId) => {
        if (!readerUserIds.has(userId)) {
          (lostPageIdsByUserId[userId] || (lostPageIdsByUserId[userId] = [])).push(pageId);
        }
      });

      readerUserIds.forEach((userId) => {
        if (!prevReaderUserIds.has(userId)) {
          (gainedPageIdsByUserId[userId] || (gainedPageIdsByUserId[userId] = [])).push(pageId);
        }
      });
    });

    // Co-editing rooms are separate from the user rooms
    await sails.helpers.pageCollab.removeReaders(lostPageIdsByUserId);

    const userIds = _.union(Object.keys(lostPageIdsByUserId), Object.keys(gainedPageIdsByUserId));

    if (userIds.length === 0) {
      return;
    }

    const gainedGrants = _.flatMap(
      _.uniq(_.flatten(Object.values(gainedPageIdsByUserId))),
      (pageId) => after.grantsByPageId[pageId] || [],
    );

    const grantUsers = await User.qm.getByIds(
      _.uniq(sails.helpers.utils.mapRecords(gainedGrants, 'userId')),
    );

    const grantUserById = _.keyBy(grantUsers, 'id');

    // eslint-disable-next-line no-restricted-syntax
    for (const userId of userIds) {
      const lostPages = (lostPageIdsByUserId[userId] || []).map(
        (pageId) => before.pageById[pageId],
      );

      const gainedPages = (gainedPageIdsByUserId[userId] || []).map(
        (pageId) => after.pageById[pageId],
      );

      const messages = [
        ...sails.helpers.pages
          .sortTopDown(lostPages)
          .reverse()
          .map((page) => ({
            event: 'pageDelete',
            data: {
              item: page,
            },
          })),
        ...sails.helpers.pages.sortTopDown(gainedPages).map((page) => ({
          event: 'pageCreate',
          data: {
            item: page,
          },
        })),
        ..._.flatMap(gainedPages, (page) => after.grantsByPageId[page.id] || []).map((grant) => ({
          event: 'pagePermissionCreate',
          data: {
            item: grant,
            included: {
              users: grantUserById[grant.userId]
                ? [sails.helpers.users.presentOne(grantUserById[grant.userId], {})]
                : [],
            },
          },
        })),
      ];

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.pages.broadcast.with({
        messages,
        userIds: [userId],
      });
    }
  },
};
