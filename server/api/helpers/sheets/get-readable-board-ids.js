/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Resolves to the ids of the boards whose members can read the sheets filed under them for the
// user: the user's boards when the instance setting `boardMembersCanReadPages` is on, else null.

module.exports = {
  inputs: {
    userId: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    const config = await Config.qm.getOneMain();

    if (!config || !config.boardMembersCanReadPages) {
      return null;
    }

    const boardMemberships = await BoardMembership.qm.getByUserId(inputs.userId);

    return sails.helpers.utils.mapRecords(boardMemberships, 'boardId');
  },
};
