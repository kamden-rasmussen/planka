/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-permissions/{id}:
 *   patch:
 *     summary: Update page permission
 *     description: Updates the rights of a page permission. Write, delete and admin rights imply read, admin implies write and delete. Requires managing the page (owner, page admin, project manager or admin).
 *     tags:
 *       - Page Permissions
 *     operationId: updatePagePermission
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page permission to update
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
 *               canRead:
 *                 type: boolean
 *                 description: Whether the user can read the page
 *               canWrite:
 *                 type: boolean
 *                 description: Whether the user can edit the page and create sub-pages
 *               canDelete:
 *                 type: boolean
 *                 description: Whether the user can delete the page
 *               isAdmin:
 *                 type: boolean
 *                 description: Whether the user is a page admin
 *     responses:
 *       200:
 *         description: Page permission updated successfully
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
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_PERMISSION_NOT_FOUND: {
    pagePermissionNotFound: 'Page permission not found',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    canRead: {
      type: 'boolean',
    },
    canComment: {
      type: 'boolean',
    },
    canWrite: {
      type: 'boolean',
    },
    canDelete: {
      type: 'boolean',
    },
    isAdmin: {
      type: 'boolean',
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pagePermissionNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    let pagePermission = await PagePermission.qm.getOneById(inputs.id);

    if (!pagePermission) {
      throw Errors.PAGE_PERMISSION_NOT_FOUND;
    }

    const { page, ancestors, project } = await sails.helpers.pages
      .getPathToProjectById(pagePermission.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_PERMISSION_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_PERMISSION_NOT_FOUND; // Forbidden
    }

    if (!permissions.canManage) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const values = _.pick(inputs, ['canRead', 'canComment', 'canWrite', 'canDelete', 'isAdmin']);

    pagePermission = await sails.helpers.pagePermissions.updateOne.with({
      values,
      page,
      project,
      record: pagePermission,
      actorUser: currentUser,
      request: this.req,
    });

    if (!pagePermission) {
      throw Errors.PAGE_PERMISSION_NOT_FOUND;
    }

    return {
      item: pagePermission,
    };
  },
};
