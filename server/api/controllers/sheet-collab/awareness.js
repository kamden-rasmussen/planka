/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/collab/awareness:
 *   post:
 *     summary: Push an awareness update of a sheet (socket only)
 *     description: Relays an awareness update (cursor, selection, user) as `sheetAwareness` to the other sockets of the sheet. Not persisted. Requires having joined, and read access (re-checked on every call).
 *     tags:
 *       - Sheets
 *     operationId: updateSheetCollabAwareness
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
 *                 description: Base64 awareness update
 *     responses:
 *       200:
 *         description: Relayed
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 */

const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');

const Errors = {
  SOCKET_REQUIRED: {
    socketRequired: 'Socket connection required',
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
      maxLength: 65536,
    },
  },

  exits: {
    socketRequired: {
      responseType: 'badRequest',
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
      .updateAwareness({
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
          case 'invalidUpdate':
            throw Errors.INVALID_UPDATE;
          default:
            throw error;
        }
      });

    return {
      item: null,
    };
  },
};
