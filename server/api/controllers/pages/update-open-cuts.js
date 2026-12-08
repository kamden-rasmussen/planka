/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/open-cuts:
 *   put:
 *     summary: Set open toggles of page
 *     description: Replaces the keys of the open toggles ({% cut %}) of a page. The state is shared, everyone who can read the page sees (and, live, follows) it. Requires write access to the page. Does not change the content or the live document.
 *     tags:
 *       - Pages
 *     operationId: updatePageOpenCuts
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
 *               - openCuts
 *             properties:
 *               openCuts:
 *                 type: array
 *                 maxItems: 500
 *                 items:
 *                   type: string
 *                   maxLength: 1024
 *                 description: Keys of the open toggles
 *                 example: ["Ward Business/Ordinations"]
 *     responses:
 *       200:
 *         description: Open toggles updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Page'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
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

const MAX_KEYS = 500;
const MAX_KEY_LENGTH = 1024;

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  INVALID_OPEN_CUTS: {
    invalidOpenCuts: 'Open cuts must be an array of at most 500 strings of at most 1024 characters',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    openCuts: {
      type: 'json',
      required: true,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    invalidOpenCuts: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    if (
      !Array.isArray(inputs.openCuts) ||
      inputs.openCuts.length > MAX_KEYS ||
      !inputs.openCuts.every((key) => typeof key === 'string' && key.length <= MAX_KEY_LENGTH)
    ) {
      throw Errors.INVALID_OPEN_CUTS;
    }

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    if (!permissions.canWrite) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const openCuts = _.uniq(inputs.openCuts);

    // Not a content change: no webhook, no live document reset
    const updatedPage = await Page.qm.updateOne(page.id, {
      openCuts,
    });

    if (!updatedPage) {
      throw Errors.PAGE_NOT_FOUND;
    }

    const snapshot = await sails.helpers.pages.getAccessSnapshot(page.projectId);

    await sails.helpers.pages.broadcastToReaders.with({
      readerUserIdsByPageId: {
        [page.id]: snapshot.readerUserIdsByPageId[page.id],
      },
      messages: [
        {
          pageId: page.id,
          event: 'pageOpenCutsUpdate',
          data: {
            item: {
              id: page.id,
              openCuts,
            },
          },
        },
      ],
      request: this.req,
    });

    return {
      item: updatedPage,
    };
  },
};
