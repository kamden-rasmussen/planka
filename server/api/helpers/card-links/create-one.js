/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    values: {
      type: 'ref',
      required: true,
    },
    board: {
      type: 'ref',
      required: true,
    },
    // See getAccess
    access: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  exits: {
    alreadyLinked: {},
  },

  async fn(inputs) {
    const { card, ...values } = inputs.values;

    let cardLink;
    try {
      cardLink = await CardLink.qm.createOne({
        ...values,
        cardId: card.id,
      });
    } catch (error) {
      if (error.code === 'E_UNIQUE') {
        throw 'alreadyLinked';
      }

      throw error;
    }

    await sails.helpers.cardLinks.broadcast.with({
      event: 'cardLinkCreate',
      record: cardLink,
      board: inputs.board,
      access: inputs.access,
      request: inputs.request,
    });

    return cardLink;
  },
};
