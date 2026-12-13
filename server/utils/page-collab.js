/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Co-editing of pages: the generic collab module (./collab.js) bound to the `page` type. Rooms are
// `page-doc:<id>`, the document is persisted in `page.yjs_state`.

const collab = require('./collab');
const editNotifications = require('./edit-notifications');

const Events = {
  UPDATE: 'pageDocUpdate',
  AWARENESS: 'pageAwareness',
  RESET: 'pageDocReset',
};

collab.registerType('page', {
  table: 'page',
  roomPrefix: 'page-doc',
  idKey: 'pageId',
  events: Events,

  onEdit(pageId, userId) {
    editNotifications.trackEdit(editNotifications.ItemTypes.PAGE, pageId, userId);
  },

  async getPermissions(pageId, userId) {
    const page = await Page.qm.getOneById(pageId);
    const user = page && (await User.qm.getOneById(userId, { withDeactivated: false }));

    if (!page || !user) {
      return {
        canRead: false,
        canWrite: false,
      };
    }

    return sails.helpers.pages.getPermissions.with({
      page,
      user,
    });
  },
});

module.exports = {
  Events,
  ...collab.forType('page'),
  flushAll: collab.flushAll,
  sweep: collab.sweep,
};
