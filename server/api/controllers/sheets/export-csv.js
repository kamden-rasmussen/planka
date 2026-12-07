/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/export.csv:
 *   get:
 *     summary: Export sheet as CSV
 *     description: Returns the sheet as CSV, built from its JSON snapshot. The first line holds the column names; select values are the option names and person values the user names. Requires read access to the sheet.
 *     tags:
 *       - Sheets
 *     operationId: exportSheetCsv
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet to export
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Sheet exported successfully
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { idInput } = require('../../../utils/inputs');
const { buildCsv } = require('../../../utils/sheet-data');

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

  async fn(inputs, exits) {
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

    const data = await Sheet.qm.getDataById(sheet.id);

    const personUserIds = new Set();

    ((data && data.columns) || [])
      .filter((column) => column.type === 'person')
      .forEach((column) => {
        ((data && data.rows) || []).forEach((row) => {
          if (row.cells[column.id]) {
            personUserIds.add(row.cells[column.id]);
          }
        });
      });

    const users = await User.qm.getByIds([...personUserIds]);
    const userNameById = _.mapValues(_.keyBy(users, 'id'), (user) => user.name || user.username);

    const fileName = `${sheet.name.replace(/[^\w.-]+/g, '_') || 'sheet'}.csv`;

    this.res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
    });

    return exits.success(buildCsv(data, userNameById));
  },
};
