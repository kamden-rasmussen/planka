/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/duplicate:
 *   post:
 *     summary: Duplicate page
 *     description: Creates a deep copy of a page and all of its sub-pages, placed as a sibling right after the original. Requires read access to the page, and write access to its parent (or, for a root page, the right to create root pages). The duplicator owns the copies; the permissions are not copied.
 *     tags:
 *       - Pages
 *     operationId: duplicatePage
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page to duplicate
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               position:
 *                 type: number
 *                 minimum: 0
 *                 description: Position of the copy among its siblings (defaults to right after the original)
 *                 example: 65536
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name/title of the copy (defaults to the original name followed by "(copy)")
 *                 example: Meeting Notes (copy)
 *     responses:
 *       200:
 *         description: Page duplicated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *                 - included
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Page'
 *                 included:
 *                   type: object
 *                   required:
 *                     - pages
 *                   properties:
 *                     pages:
 *                       type: array
 *                       description: Copies of the sub-pages (parents before children)
 *                       items:
 *                         $ref: '#/components/schemas/Page'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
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
    position: {
      type: 'number',
      min: 0,
    },
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page, ancestors, project } = await sails.helpers.pages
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

    // The copy lands next to the original
    if (page.parentId) {
      const parentPermissions = await sails.helpers.pages.getPermissions.with({
        page: ancestors[0],
        ancestors: ancestors.slice(1),
        user: currentUser,
      });

      if (!parentPermissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    } else {
      const canCreateRoot = await sails.helpers.pages.canCreateRoot(currentUser, project.id);

      if (!canCreateRoot) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    const values = _.pick(inputs, ['position', 'name']);

    const { page: pageCopy, pages } = await sails.helpers.pages.duplicateOne.with({
      values,
      project,
      record: page,
      actorUser: currentUser,
      request: this.req,
    });

    return {
      item: pageCopy,
      included: {
        pages,
      },
    };
  },
};
