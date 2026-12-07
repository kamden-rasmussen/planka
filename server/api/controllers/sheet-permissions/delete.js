/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheet-permissions/{id}:
 *   delete:
 *     summary: Delete sheet permission
 *     description: Revokes a sheet permission. Requires managing the sheet (owner, sheet admin, project manager or admin), except for the user's own permission (leaving the sheet).
 *     tags:
 *       - Sheet Permissions
 *     operationId: deleteSheetPermission
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet permission to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Sheet permission deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/SheetPermission'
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
  SHEET_PERMISSION_NOT_FOUND: {
    sheetPermissionNotFound: 'Sheet permission not found',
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
    sheetPermissionNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    let sheetPermission = await SheetPermission.qm.getOneById(inputs.id);

    if (!sheetPermission) {
      throw Errors.SHEET_PERMISSION_NOT_FOUND;
    }

    const { sheet, project } = await sails.helpers.sheets
      .getPathToProjectById(sheetPermission.sheetId)
      .intercept('pathNotFound', () => Errors.SHEET_PERMISSION_NOT_FOUND);

    // A user may always leave a sheet
    if (sheetPermission.userId !== currentUser.id) {
      const permissions = await sails.helpers.sheets.getPermissions.with({
        sheet,
        user: currentUser,
      });

      if (!permissions.canRead) {
        throw Errors.SHEET_PERMISSION_NOT_FOUND; // Forbidden
      }

      if (!permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    sheetPermission = await sails.helpers.sheetPermissions.deleteOne.with({
      sheet,
      project,
      record: sheetPermission,
      actorUser: currentUser,
      request: this.req,
    });

    if (!sheetPermission) {
      throw Errors.SHEET_PERMISSION_NOT_FOUND;
    }

    return {
      item: sheetPermission,
    };
  },
};
