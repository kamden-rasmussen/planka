/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The cards of the card links (of one page or sheet) that the user can see, with their lists and
// boards. Admins and the project managers see every board of the project, other users the boards
// they are members of.

module.exports = {
  inputs: {
    cardLinks: {
      type: 'ref',
      required: true,
    },
    projectId: {
      type: 'string',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { user } = inputs;

    let cards = await Card.qm.getByIds(
      sails.helpers.utils.mapRecords(inputs.cardLinks, 'cardId', true),
    );

    const isOverride =
      user.role === User.Roles.ADMIN ||
      (await sails.helpers.users.isProjectManager(user.id, inputs.projectId));

    if (!isOverride) {
      const boardMemberships = await BoardMembership.qm.getByUserId(user.id);
      const boardIds = new Set(sails.helpers.utils.mapRecords(boardMemberships, 'boardId'));

      cards = cards.filter((card) => boardIds.has(card.boardId));
    }

    const cardIds = new Set(sails.helpers.utils.mapRecords(cards));

    const lists = await List.qm.getByIds(sails.helpers.utils.mapRecords(cards, 'listId', true));
    const boards = await Board.qm.getByIds(sails.helpers.utils.mapRecords(cards, 'boardId', true));

    return {
      cards,
      lists,
      boards,
      cardLinks: inputs.cardLinks.filter((cardLink) => cardIds.has(cardLink.cardId)),
    };
  },
};
