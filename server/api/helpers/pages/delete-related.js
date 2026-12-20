/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Deletes the descendants of the given pages and the permissions of all of them.

module.exports = {
  inputs: {
    recordOrRecords: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    let pageIds;
    if (_.isPlainObject(inputs.recordOrRecords)) {
      pageIds = [inputs.recordOrRecords.id];
    } else if (_.every(inputs.recordOrRecords, _.isPlainObject)) {
      pageIds = sails.helpers.utils.mapRecords(inputs.recordOrRecords);
    }

    if (!pageIds || pageIds.length === 0) {
      return {
        descendants: [],
        pagePermissions: [],
      };
    }

    let descendants = await Page.qm.getDescendantsByIds(pageIds);
    const descendantIds = sails.helpers.utils.mapRecords(descendants);

    if (descendantIds.length > 0) {
      descendants = await Page.qm.delete({
        id: descendantIds,
      });
    }

    await CardLink.qm.delete({
      pageId: [...pageIds, ...descendantIds],
    });

    await PageComment.qm.delete({
      pageId: [...pageIds, ...descendantIds],
    });

    const pagePermissions = await PagePermission.qm.delete({
      pageId: [...pageIds, ...descendantIds],
    });

    return {
      descendants,
      pagePermissions,
    };
  },
};
