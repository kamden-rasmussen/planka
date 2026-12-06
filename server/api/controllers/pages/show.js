/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}:
 *   get:
 *     summary: Get page details
 *     description: Retrieves a page, the memberships of its root page and related users. Requires access to the page. A socket request also subscribes to the updates of the whole page tree.
 *     tags:
 *       - Pages
 *     operationId: getPage
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page to retrieve
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Page details retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *                 - included
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Page'
 *                 included:
 *                   type: object
 *                   required:
 *                     - pageMemberships
 *                     - users
 *                   properties:
 *                     pageMemberships:
 *                       type: array
 *                       description: Memberships of the root page
 *                       items:
 *                         $ref: '#/components/schemas/PageMembership'
 *                     users:
 *                       type: array
 *                       description: Members, creator and last updater
 *                       items:
 *                         $ref: '#/components/schemas/User'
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

    const { page, rootPage } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const access = await sails.helpers.pages.getAccess(page, currentUser, rootPage);

    if (!access) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const pageMemberships = await PageMembership.qm.getByPageId(rootPage.id);

    const userIds = _.union(
      sails.helpers.utils.mapRecords(pageMemberships, 'userId'),
      _.compact([page.createdById, page.updatedById]),
    );

    const users = await User.qm.getByIds(userIds);

    if (this.req.isSocket) {
      sails.sockets.join(this.req, `page:${rootPage.id}`);
    }

    return {
      item: page,
      included: {
        pageMemberships,
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
