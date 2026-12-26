/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}:
 *   get:
 *     summary: Get page details
 *     description: Retrieves a page, the permissions granted on it and on its ancestors (those the current user can read) and related users. Requires read access to the page.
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
 *                     - pagePermissions
 *                     - users
 *                   properties:
 *                     pagePermissions:
 *                       type: array
 *                       description: Permissions granted on the page and on its ancestors the current user can read
 *                       items:
 *                         $ref: '#/components/schemas/PagePermission'
 *                     users:
 *                       type: array
 *                       description: Grantees, owner, creator and last updater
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
const { computePermissions } = require('../../../utils/page-permissions');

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

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const isOverride = await sails.helpers.pages.isManager(currentUser, page.projectId);

    const boardIds = isOverride
      ? null
      : await sails.helpers.pages.getReadableBoardIds(currentUser.id);

    // Page first, then its ancestors
    const path = [page, ...ancestors];

    const boardMemberships = isOverride ? [] : await BoardMembership.qm.getByUserId(currentUser.id);
    const memberBoardIds = sails.helpers.utils.mapRecords(boardMemberships, 'boardId');
    const grants = await PagePermission.qm.getByPageIds(sails.helpers.utils.mapRecords(path));
    const grantByPageId = _.keyBy(
      grants.filter((grant) => grant.userId === currentUser.id),
      'pageId',
    );

    // An ancestor is readable if the user can read it through itself or its own ancestors
    const readablePageIds = new Set(
      path
        .filter(
          (pathPage, index) =>
            computePermissions({
              grantByPageId,
              isOverride,
              boardIds,
              memberBoardIds,
              path: path.slice(index),
              userId: currentUser.id,
            }).canRead,
        )
        .map((pathPage) => pathPage.id),
    );

    if (!readablePageIds.has(page.id)) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const pagePermissions = grants.filter((grant) => readablePageIds.has(grant.pageId));

    const userIds = _.union(
      sails.helpers.utils.mapRecords(pagePermissions, 'userId'),
      _.compact([page.ownerUserId, page.createdById, page.updatedById]),
      _.compact(
        ancestors
          .filter((ancestor) => readablePageIds.has(ancestor.id))
          .map((ancestor) => ancestor.ownerUserId),
      ),
    );

    const users = await User.qm.getByIds(userIds);

    return {
      item: page,
      included: {
        pagePermissions,
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
