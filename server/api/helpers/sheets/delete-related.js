/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Deletes the permissions, edit sessions, subscriptions and edit notifications of the given
// (already deleted) sheets and frees their Yjs documents.

const editNotifications = require('../../../utils/edit-notifications');

module.exports = {
  inputs: {
    recordOrRecords: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    let sheetIds;

    if (_.isPlainObject(inputs.recordOrRecords)) {
      sheetIds = [inputs.recordOrRecords.id];
    } else if (_.every(inputs.recordOrRecords, _.isPlainObject)) {
      sheetIds = sails.helpers.utils.mapRecords(inputs.recordOrRecords);
    }

    if (!sheetIds || sheetIds.length === 0) {
      return {
        sheetPermissions: [],
      };
    }

    await CardLink.qm.delete({
      sheetId: sheetIds,
    });

    const sheetPermissions = await SheetPermission.qm.delete({
      sheetId: sheetIds,
    });

    await editNotifications.deleteForItems(editNotifications.ItemTypes.SHEET, sheetIds);

    await sails.helpers.sheetCollab.dropDocs(sheetIds);

    return {
      sheetPermissions,
    };
  },
};
