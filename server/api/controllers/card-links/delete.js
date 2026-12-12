/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /card-links/{id}:
 *   delete:
 *     summary: Unlink a page or sheet from a card
 *     description: Removes a card link. The page or sheet is kept. Requires board editor permissions and read access to the page or sheet.
 *     tags:
 *       - Card Links
 *     operationId: deleteCardLink
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the card link to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Card link deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/CardLink'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  CARD_LINK_NOT_FOUND: {
    cardLinkNotFound: 'Card link not found',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    cardLinkNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const cardLink = await CardLink.qm.getOneById(inputs.id);

    if (!cardLink) {
      throw Errors.CARD_LINK_NOT_FOUND;
    }

    const { board, project } = await sails.helpers.cards
      .getPathToProjectById(cardLink.cardId)
      .intercept('pathNotFound', () => Errors.CARD_LINK_NOT_FOUND);

    const boardMembership = await BoardMembership.qm.getOneByBoardIdAndUserId(
      board.id,
      currentUser.id,
    );

    const access = await sails.helpers.cardLinks.getAccess(project.id);

    if (
      !boardMembership ||
      !sails.helpers.cardLinks.getReaderUserIds(cardLink, access).has(currentUser.id)
    ) {
      throw Errors.CARD_LINK_NOT_FOUND; // Forbidden
    }

    if (boardMembership.role !== BoardMembership.Roles.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const deletedCardLink = await sails.helpers.cardLinks.deleteOne.with({
      access,
      board,
      record: cardLink,
      request: this.req,
    });

    if (!deletedCardLink) {
      throw Errors.CARD_LINK_NOT_FOUND;
    }

    return {
      item: sails.helpers.cardLinks.presentOne(deletedCardLink, access),
    };
  },
};
