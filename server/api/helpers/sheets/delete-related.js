/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Deletes the permissions of the given (already deleted) sheets and frees their Yjs documents.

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

    await sails.helpers.sheetCollab.dropDocs(sheetIds);

    return {
      sheetPermissions,
    };
  },
};
