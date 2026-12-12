/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/duplicate:
 *   post:
 *     summary: Duplicate sheet
 *     description: Copies a sheet (its columns and, unless `includeRows` is false, its rows) right after the original. Requires read access to the sheet and the right to create sheets in its project. The current user owns the copy, and the permissions are not copied.
 *     tags:
 *       - Sheets
 *     operationId: duplicateSheet
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet to duplicate
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               position:
 *                 type: number
 *                 minimum: 0
 *                 description: Position of the copy (default is right after the original)
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name of the copy (default is the name of the original with " (copy)")
 *               includeRows:
 *                 type: boolean
 *                 default: true
 *                 description: Whether to copy the rows too
 *     responses:
 *       200:
 *         description: Sheet duplicated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *                 - included
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Sheet'
 *                 included:
 *                   type: object
 *                   required:
 *                     - sheetPermissions
 *                   properties:
 *                     sheetPermissions:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/SheetPermission'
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
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    position: {
      type: 'number',
      min: 0,
    },
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
    },
    includeRows: {
      type: 'boolean',
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { sheet, project } = await sails.helpers.sheets
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.SHEET_NOT_FOUND);

    const { canRead, canWrite } = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    // The copy of a tab is another tab of the same sheet
    const canCreate = sheet.isTab
      ? canWrite
      : await sails.helpers.sheets.canCreateRoot(currentUser, project.id);

    if (!canCreate) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const values = _.pick(inputs, ['position', 'name', 'includeRows']);

    const sheetCopy = await sails.helpers.sheets.duplicateOne.with({
      values,
      project,
      record: sheet,
      actorUser: currentUser,
      request: this.req,
    });

    // The copies of the tabs of the sheet
    const tabCopies = sheetCopy.isTab ? [] : await Sheet.qm.getByParentIds([sheetCopy.id]);

    return {
      item: sheetCopy,
      included: {
        sheets: tabCopies,
        sheetPermissions: [],
      },
    };
  },
};
