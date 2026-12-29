/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/collab/update:
 *   post:
 *     summary: Push a Yjs document update of a sheet (socket only)
 *     description: Applies a Yjs update to the sheet's document and relays it as `sheetDocUpdate` to the other sockets of the sheet. Requires having joined, and write access (re-checked on every call).
 *     tags:
 *       - Sheets
 *     operationId: updateSheetCollab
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
 *               - update
 *             properties:
 *               update:
 *                 type: string
 *                 description: Base64 Yjs update
 *     responses:
 *       200:
 *         description: Applied
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 */

const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');
const sheetRecalc = require('../../../utils/sheet-recalc');

const Errors = {
  SOCKET_REQUIRED: {
    socketRequired: 'Socket connection required',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  NOT_JOINED: {
    notJoined: 'Not joined',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  INVALID_UPDATE: {
    invalidUpdate: 'Invalid update',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    update: {
      type: 'string',
      required: true,
      maxLength: 4194304,
    },
  },

  exits: {
    socketRequired: {
      responseType: 'badRequest',
    },
    notEnoughRights: {
      responseType: 'forbidden',
    },
    notJoined: {
      responseType: 'conflict',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
    invalidUpdate: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    if (!this.req.isSocket) {
      throw Errors.SOCKET_REQUIRED;
    }

    await sheetCollab
      .update({
        id: inputs.id,
        req: this.req,
        update: inputs.update,
      })
      .catch((error) => {
        switch (error) {
          case 'notJoined':
            throw Errors.NOT_JOINED;
          case 'notFound':
            throw Errors.SHEET_NOT_FOUND; // Forbidden
          case 'notEnoughRights':
            throw Errors.NOT_ENOUGH_RIGHTS;
          case 'invalidUpdate':
            throw Errors.INVALID_UPDATE;
          default:
            throw error;
        }
      });

    sheetRecalc.schedule(inputs.id).catch((error) => sails.log.error(error));

    return {
      item: null,
    };
  },
};
