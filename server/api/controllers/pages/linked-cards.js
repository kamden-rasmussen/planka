/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/linked-cards:
 *   get:
 *     summary: Get the cards linking to a page
 *     description: Retrieves the cards the page is linked to that the current user can see, with their card links, lists and boards. Requires read access to the page.
 *     tags:
 *       - Card Links
 *     operationId: getPageLinkedCards
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Linked cards retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - items
 *                 - included
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Card'
 *                 included:
 *                   type: object
 *                   required:
 *                     - cardLinks
 *                     - lists
 *                     - boards
 *                   properties:
 *                     cardLinks:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/CardLink'
 *                     lists:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/List'
 *                     boards:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Board'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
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
    pageNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const { canRead } = await sails.helpers.pages.getPermissions.with({
      page,
      user: currentUser,
    });

    if (!canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const { cards, lists, boards, cardLinks } = await sails.helpers.cardLinks.getLinkedCards.with({
      // A tab shows the links of the page it belongs to
      cardLinks: await CardLink.qm.getByPageId(page.isTab ? page.parentId : page.id),
      projectId: page.projectId,
      user: currentUser,
    });

    return {
      items: cards,
      included: {
        cardLinks,
        lists,
        boards,
      },
    };
  },
};
