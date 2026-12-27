/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /card-references:
 *   get:
 *     summary: Search cards to reference
 *     description: Searches the names of the cards on every board the current user can read (trashed cards excluded). Cards of the given project come first, then the most recently changed.
 *     tags:
 *       - Cards
 *     operationId: searchCardReferences
 *     parameters:
 *       - name: search
 *         in: query
 *         required: false
 *         description: Words the card name must contain
 *         schema:
 *           type: string
 *           maxLength: 128
 *       - name: projectId
 *         in: query
 *         required: false
 *         description: ID of the project whose cards come first
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cards retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - items
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       boardName:
 *                         type: string
 *                       listName:
 *                         type: string
 *                         nullable: true
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

const buildSearchParts = require('../../../utils/build-query-parts');
const { idInput } = require('../../../utils/inputs');

module.exports = {
  inputs: {
    search: {
      type: 'string',
      maxLength: 128,
    },
    projectId: idInput,
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    // The boards of projects/index
    const fullyVisibleProjectIds = await sails.helpers.users.getManagerProjectIds(currentUser.id);

    if (currentUser.role === User.Roles.ADMIN) {
      const sharedProjects = await Project.qm.getShared({
        exceptIdOrIds: fullyVisibleProjectIds,
      });

      fullyVisibleProjectIds.push(...sails.helpers.utils.mapRecords(sharedProjects));
    }

    const boardMemberships = await BoardMembership.qm.getByUserId(currentUser.id);
    const fullyVisibleBoards = await Board.qm.getByProjectIds(fullyVisibleProjectIds);

    const boardIds = _.union(
      sails.helpers.utils.mapRecords(fullyVisibleBoards),
      sails.helpers.utils.mapRecords(boardMemberships, 'boardId'),
    );

    const items = await Card.qm.searchByBoardIds(boardIds, {
      searchParts: buildSearchParts(inputs.search || ''),
      projectId: inputs.projectId,
    });

    return {
      items,
    };
  },
};
