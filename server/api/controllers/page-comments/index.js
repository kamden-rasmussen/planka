/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{pageId}/comments:
 *   get:
 *     summary: Get page comments
 *     description: Retrieves the comments, replies and suggested changes on a page, and their authors. Requires read access to the page.
 *     tags:
 *       - Page Comments
 *     operationId: getPageComments
 *     parameters:
 *       - name: pageId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Page comments retrieved successfully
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
 *                     $ref: '#/components/schemas/PageComment'
 *                 included:
 *                   type: object
 *                   properties:
 *                     users:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/User'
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
    pageId: {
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

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(inputs.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const pageComments = await PageComment.qm.getByPageId(page.id);

    const users = await User.qm.getByIds(
      _.uniq(
        pageComments.flatMap((pageComment) => [pageComment.userId, pageComment.resolvedById]),
      ).filter(Boolean),
    );

    return {
      items: pageComments,
      included: {
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
