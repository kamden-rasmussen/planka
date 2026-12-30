/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/tab-order:
 *   post:
 *     summary: Reorder the tabs of a sheet
 *     description: Sets the order of all the tabs of a sheet, its own tab included. `ids` lists the sheet and each of its tabs exactly once, in the new order. Requires write access.
 *     tags:
 *       - Sheets
 *     operationId: setSheetTabOrder
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet (not of one of its tabs)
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
 *               - ids
 *             properties:
 *               ids:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Tabs reordered; the sheet and its tabs in the new order
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       422:
 *         $ref: '#/components/responses/UnprocessableEntity'
 */

const { idInput } = require('../../../utils/inputs');

const POSITION_GAP = 65536;

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  INVALID_ORDER: {
    invalidOrder: 'The order must list the sheet and each of its tabs once',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    ids: {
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
    invalidOrder: {
      responseType: 'unprocessableEntity',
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

    if (!canWrite) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    if (sheet.isTab) {
      throw Errors.INVALID_ORDER;
    }

    const records = [sheet, ...(await Sheet.qm.getByParentIds([sheet.id]))].filter(
      (record) => record.id === sheet.id || record.isTab,
    );

    const { ids } = inputs;

    if (
      !_.isArray(ids) ||
      ids.length !== records.length ||
      _.uniq(ids).length !== ids.length ||
      !records.every((record) => ids.includes(record.id))
    ) {
      throw Errors.INVALID_ORDER;
    }

    const recordById = _.keyBy(records, 'id');
    const items = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const [index, id] of ids.entries()) {
      const record = recordById[id];
      const key = id === sheet.id ? 'tabPosition' : 'position';
      const position = (index + 1) * POSITION_GAP;

      if (record[key] === position) {
        items.push(record);
      } else {
        // eslint-disable-next-line no-await-in-loop
        const item = await sails.helpers.sheets.updateOne.with({
          project,
          record,
          values: { [key]: position },
          actorUser: currentUser,
          request: this.req,
        });

        items.push(item || record);
      }
    }

    return {
      items,
    };
  },
};
