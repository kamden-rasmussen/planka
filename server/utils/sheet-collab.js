/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Co-editing of sheets: the generic collab module (./collab.js) bound to the `sheet` type. Rooms are
// `sheet-doc:<id>`, the document is persisted in `sheet.yjs_state`.

const collab = require('./collab');
const editNotifications = require('./edit-notifications');

const Events = {
  UPDATE: 'sheetDocUpdate',
  AWARENESS: 'sheetAwareness',
  RESET: 'sheetDocReset',
};

collab.registerType('sheet', {
  table: 'sheet',
  roomPrefix: 'sheet-doc',
  idKey: 'sheetId',
  events: Events,

  onEdit(sheetId, userId) {
    editNotifications.trackEdit(editNotifications.ItemTypes.SHEET, sheetId, userId);
  },

  async getPermissions(sheetId, userId) {
    const sheet = await Sheet.qm.getOneById(sheetId);
    const user = sheet && (await User.qm.getOneById(userId, { withDeactivated: false }));

    if (!sheet || !user) {
      return {
        canRead: false,
        canWrite: false,
      };
    }

    return sails.helpers.sheets.getPermissions.with({
      sheet,
      user,
    });
  },
});

module.exports = {
  Events,
  ...collab.forType('sheet'),
  flushAll: collab.flushAll,
  sweep: collab.sweep,
};
