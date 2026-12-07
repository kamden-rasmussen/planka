/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/collab/leave:
 *   post:
 *     summary: Leave the co-editing session of a sheet (socket only)
 *     description: Leaves the `sheet-doc:<id>` socket room. The document is saved and freed when its last user leaves.
 *     tags:
 *       - Sheets
 *     operationId: leaveSheetCollab
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Left
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');

const Errors = {
  SOCKET_REQUIRED: {
    socketRequired: 'Socket connection required',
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
    socketRequired: {
      responseType: 'badRequest',
    },
  },

  async fn(inputs) {
    if (!this.req.isSocket) {
      throw Errors.SOCKET_REQUIRED;
    }

    await sheetCollab.leave({
      id: inputs.id,
      req: this.req,
    });

    return {
      item: null,
    };
  },
};
