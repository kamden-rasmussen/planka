/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sends an event about a card link to the users who can see the card's board and read the link's
// target.

module.exports = {
  inputs: {
    event: {
      type: 'string',
      required: true,
    },
    record: {
      type: 'ref',
      required: true,
    },
    board: {
      type: 'ref',
      required: true,
    },
    access: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { record, board, access } = inputs;

    const readerUserIds = sails.helpers.cardLinks.getReaderUserIds(record, access);

    if (readerUserIds.size === 0) {
      return;
    }

    const boardMemberUserIds = await sails.helpers.boards.getMemberUserIds(board.id);
    const projectManagers = await ProjectManager.qm.getByProjectId(board.projectId);
    const adminUserIds = await sails.helpers.users.getAllActiveIds(User.Roles.ADMIN);

    // Readers already include the admins and the project managers
    const boardViewerUserIds = new Set([
      ...boardMemberUserIds,
      ...sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      ...adminUserIds,
    ]);

    await sails.helpers.pages.broadcast.with({
      userIds: [...readerUserIds].filter((userId) => boardViewerUserIds.has(userId)),
      messages: [
        {
          event: inputs.event,
          data: {
            item: sails.helpers.cardLinks.presentOne(record, access),
          },
        },
      ],
      request: inputs.request,
    });
  },
};
