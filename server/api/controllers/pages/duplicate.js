/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}/duplicate:
 *   post:
 *     summary: Duplicate page
 *     description: Creates a deep copy of a page and all of its sub-pages, placed as a sibling right after the original. Requires editor access to the page; duplicating a root page requires being a project manager or an admin, and makes the duplicator an editor member of the copy.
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
 *                     - pageMemberships
 *                   properties:
 *                     pages:
 *                       type: array
 *                       description: Copies of the sub-pages (parents before children)
 *                       items:
 *                         $ref: '#/components/schemas/Page'
 *                     pageMemberships:
 *                       type: array
 *                       description: Membership of the duplicator (only when a root page is duplicated)
 *                       items:
 *                         $ref: '#/components/schemas/PageMembership'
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

    const { page, rootPage, project } = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const access = await sails.helpers.pages.getAccess(page, currentUser, rootPage);

    if (!access) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    if (access !== Page.Accesses.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    if (!page.parentId) {
      // The copy would be a new root page
      const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

      if (!isManager) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    const values = _.pick(inputs, ['position', 'name']);

    const {
      page: pageCopy,
      pageMembership,
      pages,
    } = await sails.helpers.pages.duplicateOne.with({
      values,
      project,
      rootPage,
      record: page,
      actorUser: currentUser,
      request: this.req,
    });

    return {
      item: pageCopy,
      included: {
        pages,
        pageMemberships: pageMembership ? [pageMembership] : [],
      },
    };
  },
};
