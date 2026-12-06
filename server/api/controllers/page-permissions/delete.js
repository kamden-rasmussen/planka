/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-permissions/{id}:
 *   delete:
 *     summary: Delete page permission
 *     description: Revokes a page permission. Requires managing the page (owner, page admin, project manager or admin), except for the user's own permission (leaving the page).
 *     tags:
 *       - Page Permissions
 *     operationId: deletePagePermission
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page permission to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Page permission deleted successfully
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

    // A user may always leave a page
    if (pagePermission.userId !== currentUser.id) {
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
    }

    pagePermission = await sails.helpers.pagePermissions.deleteOne.with({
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
