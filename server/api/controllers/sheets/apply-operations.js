/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/operations:
 *   post:
 *     summary: Apply operations to a sheet
 *     description: Applies 1-500 operations, in order, in one transaction, to the live Yjs document of the sheet. Connected editors merge the change live (`sheetDocUpdate`), and the JSON snapshot (`included.data`) is recomputed and stored. If any operation is invalid the response is 422 with the `index` of the operation and nothing is applied. Requires write access (404 without read access, 403 for read-only). Operations are `setCell` (`rowId`, `columnId`, `value`; null clears; a select value is an option id or name, case-insensitive; a person value is a user id; dates are `YYYY-MM-DD`), `addRow` (`cells` by column id or exact column name, `afterRowId` - null for the top, omitted for the end, `hidden`), `deleteRow` (`rowId`), `moveRow` (`rowId`, `afterRowId` - null for the top), `setRowHidden` (`rowId`, `hidden`; hidden rows are shared, marked `hidden: true` in the snapshot), `mergeCells` (`rowId`, `columnId`, `endRowId`, `endColumnId`: two opposite corners; overlapping merges are replaced and only the top-left value is kept; the result has `mergeId`), `unmergeCells` (`rowId`, `columnId` of any cell of the merge), `addColumn` (`name`, `type`, `options` as `[{ name, color? }]`, `width`, `afterColumnId`), `updateColumn` (`columnId`, `name`, `width`, `options`; the type cannot be changed), `deleteColumn` (`columnId`) and `moveColumn` (`columnId`, `afterColumnId` - null for the first position).
 *     tags:
 *       - Sheets
 *     operationId: applySheetOperations
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet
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
 *               - operations
 *             properties:
 *               operations:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 500
 *                 items:
 *                   type: object
 *                   required:
 *                     - op
 *                   properties:
 *                     op:
 *                       type: string
 *                       enum: [setCell, addRow, deleteRow, moveRow, setRowHidden, mergeCells, unmergeCells, addColumn, updateColumn, deleteColumn, moveColumn]
 *                   additionalProperties: true
 *           example:
 *             operations:
 *               - op: addRow
 *                 cells:
 *                   Name: Alice
 *                   Status: Done
 *     responses:
 *       200:
 *         description: Operations applied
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
 *                     - data
 *                     - results
 *                   properties:
 *                     data:
 *                       type: object
 *                       description: The recomputed JSON snapshot `{ columns, rows }`
 *                     results:
 *                       type: array
 *                       description: One entry per operation that creates something
 *                       items:
 *                         type: object
 *                         properties:
 *                           index:
 *                             type: integer
 *                           rowId:
 *                             type: string
 *                           columnId:
 *                             type: string
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       422:
 *         description: An operation is invalid, nothing was applied
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 code:
 *                   type: string
 *                   example: E_UNPROCESSABLE_ENTITY
 *                 index:
 *                   type: integer
 *                   nullable: true
 *                   description: Index of the invalid operation
 *                 message:
 *                   type: string
 */

const Y = require('yjs');

const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');
const sheetRecalc = require('../../../utils/sheet-recalc');
const { buildState, docToSnapshot, validateSnapshot } = require('../../../utils/sheet-data');
const {
  MAX_OPERATIONS,
  OperationError,
  applyOperations,
  collectStrings,
} = require('../../../utils/sheet-ops');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  INVALID_OPERATION: (index, message) => ({
    invalidOperation: {
      index,
      message,
    },
  }),
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    operations: {
      type: 'json',
      required: true,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
    invalidOperation: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { sheet, project } = await sails.helpers.sheets
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.SHEET_NOT_FOUND);

    const permissions = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    if (!permissions.canWrite) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const { operations } = inputs;

    if (!Array.isArray(operations) || operations.length < 1 || operations.length > MAX_OPERATIONS) {
      throw Errors.INVALID_OPERATION(
        null,
        `operations must be an array of 1-${MAX_OPERATIONS} operations`,
      );
    }

    const users = await User.qm.getByIds(collectStrings(operations));
    const userIds = new Set(sails.helpers.utils.mapRecords(users, 'id'));

    // A sheet whose document was never built has it built from its snapshot
    const data = await Sheet.qm.getDataById(sheet.id);

    let results;
    let snapshot;

    try {
      const mutation = await sheetCollab.mutate(
        sheet.id,
        (doc) => {
          if (doc.getArray('columns').length === 0 && doc.getArray('rows').length === 0 && data) {
            Y.applyUpdate(doc, buildState(data));
          }

          const applied = applyOperations(doc, operations, {
            userIds,
          });

          const message = validateSnapshot(docToSnapshot(doc));

          if (message) {
            throw new OperationError(operations.length - 1, message);
          }

          return applied;
        },
        docToSnapshot,
      );

      results = mutation.result;
      snapshot = mutation.read;
    } catch (error) {
      if (error instanceof OperationError) {
        throw Errors.INVALID_OPERATION(error.index, error.message);
      }

      throw error;
    }

    // Stores the snapshot, bumps `updatedById`, and sends `sheetUpdate` and the webhook
    const updatedSheet = await sails.helpers.sheets.updateOne.with({
      values: {
        data: snapshot,
      },
      project,
      record: sheet,
      actorUser: currentUser,
      request: this.req,
    });

    if (!updatedSheet) {
      throw Errors.SHEET_NOT_FOUND;
    }

    await sheetRecalc.run(sheetRecalc.getRootId(sheet));

    return {
      item: updatedSheet,
      included: {
        data: await Sheet.qm.getDataById(sheet.id),
        formulas: await sheetRecalc.getFormulas(sheet.id),
        results,
      },
    };
  },
};
