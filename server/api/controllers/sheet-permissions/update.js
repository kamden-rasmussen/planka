/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheet-permissions/{id}:
 *   patch:
 *     summary: Update sheet permission
 *     description: Updates the rights of a sheet permission. Write, delete and admin rights imply read, admin implies write and delete. Requires managing the sheet (owner, sheet admin, project manager or admin).
 *     tags:
 *       - Sheet Permissions
 *     operationId: updateSheetPermission
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet permission to update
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
 *                 description: Whether the user can read the sheet
 *               canWrite:
 *                 type: boolean
 *                 description: Whether the user can edit the sheet and create sub-sheets
 *               canDelete:
 *                 type: boolean
 *                 description: Whether the user can delete the sheet
 *               isAdmin:
 *                 type: boolean
 *                 description: Whether the user is a sheet admin
 *     responses:
 *       200:
 *         description: Sheet permission updated successfully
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
    canRead: {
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

    const values = _.pick(inputs, ['canRead', 'canWrite', 'canDelete', 'isAdmin']);

    sheetPermission = await sails.helpers.sheetPermissions.updateOne.with({
      values,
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
