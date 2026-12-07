/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/shareable-users:
 *   get:
 *     summary: Search users a page can be shared with
 *     description: Returns up to 20 active users matching the search, for the share and transfer-ownership pickers. Non-admins only see users related to the page - members of the boards of its project, managers of the project, users holding a permission on the page or its ancestors, and their owners - while instance admins can search every active user. Only public fields are returned (the email is included for admins only). Requires managing the page.
 *     tags:
 *       - Pages
 *     operationId: getPageShareableUsers
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *       - name: search
 *         in: query
 *         required: false
 *         description: Case-insensitive prefix of the name or username (and of the email, for admins)
 *         schema:
 *           type: string
 *           maxLength: 128
 *           example: john
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - items
 *               properties:
 *                 items:
 *                   type: array
 *                   maxItems: 20
 *                   items:
 *                     type: object
 *                     required:
 *                       - id
 *                       - name
 *                     properties:
 *                       id:
 *                         type: string
 *                         example: "1357158568008091265"
 *                       name:
 *                         type: string
 *                       username:
 *                         type: string
 *                         nullable: true
 *                       avatar:
 *                         type: object
 *                         nullable: true
 *                       email:
 *                         type: string
 *                         description: Only for instance admins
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

const LIMIT = 20;

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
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
    search: {
      type: 'string',
      maxLength: 128,
      allowNull: true,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    if (!permissions.canManage) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const isAdmin = currentUser.role === User.Roles.ADMIN;
    let userIds = null; // Every active user

    if (!isAdmin) {
      const path = [page, ...ancestors];

      const [boardMemberships, projectManagers, pagePermissions] = await Promise.all([
        BoardMembership.qm.getByProjectId(page.projectId),
        ProjectManager.qm.getByProjectId(page.projectId),
        PagePermission.qm.getByPageIds(sails.helpers.utils.mapRecords(path)),
      ]);

      userIds = _.union(
        sails.helpers.utils.mapRecords(boardMemberships, 'userId'),
        sails.helpers.utils.mapRecords(projectManagers, 'userId'),
        sails.helpers.utils.mapRecords(pagePermissions, 'userId'),
        _.compact(path.map((pathPage) => pathPage.ownerUserId)),
      );
    }

    const users = await User.qm.getActiveBySearch({
      userIds,
      search: inputs.search || '',
      includeEmail: isAdmin,
      limit: LIMIT,
    });

    const fieldNames = ['id', 'name', 'username', 'avatar'];

    if (isAdmin) {
      fieldNames.push('email');
    }

    return {
      items: sails.helpers.users
        .presentMany(users, currentUser)
        .map((user) => _.pick(user, fieldNames)),
    };
  },
};
