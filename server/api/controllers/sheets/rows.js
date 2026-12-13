/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/rows:
 *   get:
 *     summary: Get sheet rows as a readable table
 *     description: Returns the columns and a page of the rows of the sheet, from its live document (or its snapshot). Cells are keyed by column name with display values - select shows the option name, person the user name, checkbox a boolean, date `YYYY-MM-DD`; empty cells are null. Requires read access to the sheet.
 *     tags:
 *       - Sheets
 *     operationId: getSheetRows
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *       - name: limit
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 1000
 *           default: 200
 *       - name: offset
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *     responses:
 *       200:
 *         description: Rows retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - columns
 *                 - rows
 *                 - total
 *                 - limit
 *                 - offset
 *               properties:
 *                 columns:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       type:
 *                         type: string
 *                       options:
 *                         type: array
 *                         items:
 *                           type: object
 *                 rows:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       cells:
 *                         type: object
 *                         description: Display values by column name
 *                       hidden:
 *                         type: boolean
 *                         description: Present (true) when the row is hidden in the sheet
 *                 merges:
 *                   type: array
 *                   description: Merged blocks of the sheet, by the ids of their corner rows and columns (top-left, bottom-right); only the top-left cell holds a value
 *                   items:
 *                     type: object
 *                 total:
 *                   type: integer
 *                   description: Number of rows of the sheet
 *                 limit:
 *                   type: integer
 *                 offset:
 *                   type: integer
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const Y = require('yjs');

const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');
const { docToSnapshot } = require('../../../utils/sheet-data');

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;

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
    limit: {
      type: 'number',
      min: 1,
      max: MAX_LIMIT,
      isInteger: true,
    },
    offset: {
      type: 'number',
      min: 0,
      isInteger: true,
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

    const limit = inputs.limit || DEFAULT_LIMIT;
    const offset = inputs.offset || 0;

    let snapshot;
    const state = await sheetCollab.getState(sheet.id);

    if (state) {
      const doc = new Y.Doc({ gc: false });
      Y.applyUpdate(doc, new Uint8Array(state));
      snapshot = docToSnapshot(doc);
      doc.destroy();
    } else {
      snapshot = (await Sheet.qm.getDataById(sheet.id)) || {
        columns: [],
        rows: [],
      };
    }

    const columns = snapshot.columns || [];
    const allRows = snapshot.rows || [];
    const pageRows = allRows.slice(offset, offset + limit);

    const personColumnIds = columns.filter((column) => column.type === 'person').map((c) => c.id);
    const userIds = new Set();

    pageRows.forEach((row) => {
      personColumnIds.forEach((columnId) => {
        if (row.cells[columnId]) {
          userIds.add(row.cells[columnId]);
        }
      });
    });

    const users = await User.qm.getByIds([...userIds]);
    const userNameById = _.mapValues(_.keyBy(users, 'id'), (user) => user.name || user.username);

    const formatValue = (column, value) => {
      if (_.isNil(value) || value === '') {
        return column.type === 'checkbox' ? false : null;
      }

      switch (column.type) {
        case 'select': {
          const option = (column.options || []).find((item) => item.id === value);

          return option ? option.name : null;
        }
        case 'person':
          return userNameById[value] || null;
        case 'checkbox':
          return !!value;
        default:
          return value;
      }
    };

    return {
      columns: columns.map(({ id, name, type, options }) => ({
        id,
        name,
        type,
        options: type === 'select' ? options || [] : [],
      })),
      rows: pageRows.map((row) => ({
        id: row.id,
        cells: Object.fromEntries(
          columns.map((column) => [column.name, formatValue(column, row.cells[column.id])]),
        ),
        ...(row.hidden && { hidden: true }),
      })),
      merges: snapshot.merges || [],
      total: allRows.length,
      limit,
      offset,
    };
  },
};
