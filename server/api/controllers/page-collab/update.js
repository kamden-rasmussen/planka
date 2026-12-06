/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/collab/update:
 *   post:
 *     summary: Push a Yjs document update of a page (socket only)
 *     description: Applies a Yjs update to the page's document and relays it as `pageDocUpdate` to the other sockets of the page. Requires having joined, and write access (re-checked on every call).
 *     tags:
 *       - Pages
 *     operationId: updatePageCollab
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page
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
const pageCollab = require('../../../utils/page-collab');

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
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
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
    pageNotFound: {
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

    await pageCollab
      .update({
        pageId: inputs.id,
        req: this.req,
        update: inputs.update,
      })
      .catch((error) => {
        switch (error) {
          case 'notJoined':
            throw Errors.NOT_JOINED;
          case 'notFound':
            throw Errors.PAGE_NOT_FOUND; // Forbidden
          case 'notEnoughRights':
            throw Errors.NOT_ENOUGH_RIGHTS;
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
