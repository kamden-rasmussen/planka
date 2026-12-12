/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    record: {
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

  async fn(inputs) {
    const cardLink = await CardLink.qm.deleteOne(inputs.record.id);

    if (cardLink) {
      await sails.helpers.cardLinks.broadcast.with({
        event: 'cardLinkDelete',
        record: cardLink,
        board: inputs.board,
        access: inputs.access,
        request: inputs.request,
      });
    }

    return cardLink;
  },
};
