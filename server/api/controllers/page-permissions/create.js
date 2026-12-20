/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{pageId}/permissions:
 *   post:
 *     summary: Grant page permission
 *     description: Grants a user permissions on a page and all of its sub-pages. Write, delete and admin rights imply read, admin implies write and delete. Requires managing the page (owner, page admin, project manager or admin).
 *     tags:
 *       - Page Permissions
 *     operationId: createPagePermission
 *     parameters:
 *       - name: pageId
 *         in: path
 *         required: true
 *         description: ID of the page to grant the permission on
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user to grant the permission to
 *                 example: "1357158568008091265"
 *               canRead:
 *                 type: boolean
 *                 default: true
 *                 description: Whether the user can read the page
 *               canComment:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user can comment on the page and suggest changes (without editing it)
 *               canWrite:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user can edit the page and create sub-pages
 *               canDelete:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user can delete the page
 *               isAdmin:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user is a page admin
 *     responses:
 *       200:
 *         description: Page permission created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/PagePermission'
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
 *       422:
 *         $ref: '#/components/responses/UnprocessableEntity'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
  USER_IS_PAGE_OWNER: {
    userIsPageOwner: 'User is page owner',
  },
  USER_ALREADY_HAS_PAGE_PERMISSION: {
    userAlreadyHasPagePermission: 'User already has page permission',
  },
};

module.exports = {
  inputs: {
    pageId: {
      ...idInput,
      required: true,
    },
    userId: {
      ...idInput,
      required: true,
    },
    canRead: {
      type: 'boolean',
      defaultsTo: true,
    },
    canComment: {
      type: 'boolean',
      defaultsTo: false,
    },
    canWrite: {
      type: 'boolean',
      defaultsTo: false,
    },
    canDelete: {
      type: 'boolean',
      defaultsTo: false,
    },
    isAdmin: {
      type: 'boolean',
      defaultsTo: false,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    userNotFound: {
      responseType: 'notFound',
    },
    userIsPageOwner: {
      responseType: 'unprocessableEntity',
    },
    userAlreadyHasPagePermission: {
      responseType: 'conflict',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page, ancestors, project } = await sails.helpers.pages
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

    if (!permissions.canManage) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const user = await User.qm.getOneById(inputs.userId, {
      withDeactivated: false,
    });

    if (!user) {
      throw Errors.USER_NOT_FOUND;
    }

    // The owner already has every right
    if (user.id === page.ownerUserId) {
      throw Errors.USER_IS_PAGE_OWNER;
    }

    const pagePermission = await sails.helpers.pagePermissions.createOne
      .with({
        project,
        values: {
          ..._.pick(inputs, ['canRead', 'canComment', 'canWrite', 'canDelete', 'isAdmin']),
          page,
          user,
        },
        actorUser: currentUser,
        request: this.req,
      })
      .intercept('userAlreadyHasPagePermission', () => Errors.USER_ALREADY_HAS_PAGE_PERMISSION);

    return {
      item: pagePermission,
    };
  },
};
