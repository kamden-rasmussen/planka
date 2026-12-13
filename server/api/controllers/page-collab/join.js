/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/collab/join:
 *   post:
 *     summary: Join the co-editing session of a page (socket only)
 *     description: Joins the `page-doc:<id>` socket room and returns the page's Yjs document. Requires read access. `needsInit` is true for exactly one writer when the document has never been built; that client builds it from the markdown content and pushes it. Afterwards the socket receives `pageDocUpdate`, `pageAwareness` and `pageDocReset` events.
 *     tags:
 *       - Pages
 *     operationId: joinPageCollab
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page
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
 *                       description: Base64 awareness update of the users in the page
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
const pageCollab = require('../../../utils/page-collab');

const Errors = {
  SOCKET_REQUIRED: {
    socketRequired: 'Socket connection required',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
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
    pageNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    if (!this.req.isSocket) {
      throw Errors.SOCKET_REQUIRED;
    }

    const page = await Page.qm.getOneById(inputs.id);

    if (!page) {
      throw Errors.PAGE_NOT_FOUND;
    }

    const { canRead, canWrite } = await sails.helpers.pages.getPermissions.with({
      page,
      user: currentUser,
    });

    if (!canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const item = await pageCollab.join({
      id: page.id,
      req: this.req,
      userId: currentUser.id,
      canWrite,
      stateVector: inputs.stateVector,
    });

    // Opened: its edit notifications are read
    await editNotifications.readForUser(
      editNotifications.ItemTypes.PAGE,
      page,
      currentUser,
      this.req,
    );

    return {
      item,
    };
  },
};
