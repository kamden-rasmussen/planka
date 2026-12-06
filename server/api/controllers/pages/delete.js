/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}:
 *   delete:
 *     summary: Delete page
 *     description: Deletes a page with all of its sub-pages (and memberships, for a root page). Requires editor access to the page.
 *     tags:
 *       - Pages
 *     operationId: deletePage
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Page deleted successfully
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

    const pathToProject = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    let { page } = pathToProject;
    const { rootPage, project } = pathToProject;

    const access = await sails.helpers.pages.getAccess(page, currentUser, rootPage);

    if (!access) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    if (access !== Page.Accesses.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    page = await sails.helpers.pages.deleteOne.with({
      project,
      rootPage,
      record: page,
      actorUser: currentUser,
      request: this.req,
    });

    if (!page) {
      throw Errors.PAGE_NOT_FOUND;
    }

    return {
      item: page,
    };
  },
};
