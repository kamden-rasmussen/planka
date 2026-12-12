/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /cards/{cardId}/card-links:
 *   post:
 *     summary: Link a page or sheet to a card
 *     description: Links a page or a sheet of the card's project to a card. Requires board editor permissions and read access to the page or sheet. Exactly one of pageId and sheetId must be given.
 *     tags:
 *       - Card Links
 *     operationId: createCardLink
 *     parameters:
 *       - name: cardId
 *         in: path
 *         required: true
 *         description: ID of the card to link to
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               pageId:
 *                 type: string
 *                 description: ID of the page to link
 *                 example: "1357158568008091265"
 *               sheetId:
 *                 type: string
 *                 description: ID of the sheet to link
 *                 example: "1357158568008091266"
 *     responses:
 *       200:
 *         description: Page or sheet linked successfully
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
 *       409:
 *         $ref: '#/components/responses/Conflict'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  CARD_NOT_FOUND: {
    cardNotFound: 'Card not found',
  },
  TARGET_MUST_BE_PRESENT: {
    targetMustBePresent: 'Exactly one of pageId and sheetId must be present',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  ALREADY_LINKED: {
    alreadyLinked: 'Already linked to card',
  },
};

module.exports = {
  inputs: {
    cardId: {
      ...idInput,
      required: true,
    },
    pageId: idInput,
    sheetId: idInput,
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    cardNotFound: {
      responseType: 'notFound',
    },
    targetMustBePresent: {
      responseType: 'unprocessableEntity',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
    alreadyLinked: {
      responseType: 'conflict',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    if (!inputs.pageId === !inputs.sheetId) {
      throw Errors.TARGET_MUST_BE_PRESENT;
    }

    const { card, board, project } = await sails.helpers.cards
      .getPathToProjectById(inputs.cardId)
      .intercept('pathNotFound', () => Errors.CARD_NOT_FOUND);

    const boardMembership = await BoardMembership.qm.getOneByBoardIdAndUserId(
      board.id,
      currentUser.id,
    );

    if (!boardMembership) {
      throw Errors.CARD_NOT_FOUND; // Forbidden
    }

    if (boardMembership.role !== BoardMembership.Roles.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const access = await sails.helpers.cardLinks.getAccess(project.id);

    // The target must be in the card's project and readable by the user
    let values = inputs.pageId ? { pageId: inputs.pageId } : { sheetId: inputs.sheetId };

    // A tab stands for the page or sheet it belongs to
    const target = inputs.pageId
      ? access.pageById[inputs.pageId]
      : access.sheetById[inputs.sheetId];

    if (target && target.isTab) {
      values = inputs.pageId ? { pageId: target.parentId } : { sheetId: target.parentId };
    }

    if (!sails.helpers.cardLinks.getReaderUserIds(values, access).has(currentUser.id)) {
      throw inputs.pageId ? Errors.PAGE_NOT_FOUND : Errors.SHEET_NOT_FOUND;
    }

    const cardLink = await sails.helpers.cardLinks.createOne
      .with({
        access,
        board,
        values: {
          ...values,
          card,
          createdById: currentUser.id,
        },
        request: this.req,
      })
      .intercept('alreadyLinked', () => Errors.ALREADY_LINKED);

    return {
      item: sails.helpers.cardLinks.presentOne(cardLink, access),
    };
  },
};
