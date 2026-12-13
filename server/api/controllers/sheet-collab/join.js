/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}/collab/join:
 *   post:
 *     summary: Join the co-editing session of a sheet (socket only)
 *     description: Joins the `sheet-doc:<id>` socket room and returns the sheet's Yjs document. Requires read access. `needsInit` is true for exactly one writer when the document has never been built; that client builds it from the markdown content and pushes it. Afterwards the socket receives `sheetDocUpdate`, `sheetAwareness` and `sheetDocReset` events.
 *     tags:
 *       - Sheets
 *     operationId: joinSheetCollab
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               stateVector:
 *                 type: string
 *                 description: Base64 Yjs state vector of the client, to receive only what it is missing
 *     responses:
 *       200:
 *         description: Joined
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   type: object
 *                   properties:
 *                     state:
 *                       type: string
 *                       description: Base64 Yjs update
 *                     stateVector:
 *                       type: string
 *                       description: Base64 Yjs state vector of the server document
 *                     awareness:
 *                       type: string
 *                       nullable: true
 *                       description: Base64 awareness update of the users in the sheet
 *                     needsInit:
 *                       type: boolean
 *                     canWrite:
 *                       type: boolean
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const editNotifications = require('../../../utils/edit-notifications');
const { idInput } = require('../../../utils/inputs');
const sheetCollab = require('../../../utils/sheet-collab');

const Errors = {
  SOCKET_REQUIRED: {
    socketRequired: 'Socket connection required',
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
    stateVector: {
      type: 'string',
      maxLength: 1048576,
    },
  },

  exits: {
    socketRequired: {
      responseType: 'badRequest',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    if (!this.req.isSocket) {
      throw Errors.SOCKET_REQUIRED;
    }

    const sheet = await Sheet.qm.getOneById(inputs.id);

    if (!sheet) {
      throw Errors.SHEET_NOT_FOUND;
    }

    const { canRead, canWrite } = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    const item = await sheetCollab.join({
      id: sheet.id,
      req: this.req,
      userId: currentUser.id,
      canWrite,
      stateVector: inputs.stateVector,
    });

    // Opened: its edit notifications are read
    await editNotifications.readForUser(
      editNotifications.ItemTypes.SHEET,
      sheet,
      currentUser,
      this.req,
    );

    return {
      item,
    };
  },
};
