/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}:
 *   get:
 *     summary: Get sheet details
 *     description: Retrieves a sheet, the permissions granted on it, related users and its JSON snapshot (`included.data`, null if the sheet has never been edited). Requires read access to the sheet.
 *     tags:
 *       - Sheets
 *     operationId: getSheet
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet to retrieve
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Sheet details retrieved successfully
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
 *                     - users
 *                     - data
 *                   properties:
 *                     data:
 *                       type: object
 *                       nullable: true
 *                       description: JSON snapshot `{ columns, rows }` of the sheet (see `PATCH /sheets/{id}`)
 *                     sheetPermissions:
 *                       type: array
 *                       description: Permissions granted on the sheet
 *                       items:
 *                         $ref: '#/components/schemas/SheetPermission'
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
const sheetRecalc = require('../../../utils/sheet-recalc');

const Errors = {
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
  },

  exits: {
    sheetNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { sheet } = await sails.helpers.sheets
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.SHEET_NOT_FOUND);

    const { canRead } = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    const sheetPermissions = await SheetPermission.qm.getBySheetId(sheet.id);
    const data = await Sheet.qm.getDataById(sheet.id);

    const userIds = _.union(
      sails.helpers.utils.mapRecords(sheetPermissions, 'userId'),
      _.compact([sheet.ownerUserId, sheet.createdById, sheet.updatedById]),
    );

    const users = await User.qm.getByIds(userIds);

    return {
      item: sheet,
      included: {
        sheetPermissions,
        users: sails.helpers.users.presentMany(users, currentUser),
        data,
        formulas: await sheetRecalc.getFormulas(sheet.id),
      },
    };
  },
};
