/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}:
 *   patch:
 *     summary: Update page
 *     description: Updates a page, or moves it to another parent. Requires editor access to the page (and to the new parent). The new parent must be in the same project, and must not be the page itself or one of its descendants. Turning a root page into a sub-page, or a sub-page into a root page, requires being a project manager or an admin; the memberships of a root page that becomes a sub-page are deleted.
 *     tags:
 *       - Pages
 *     operationId: updatePage
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page to update
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               position:
 *                 type: number
 *                 minimum: 0
 *                 description: Position of the page among its siblings
 *                 example: 65536
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name/title of the page
 *                 example: Meeting Notes
 *               content:
 *                 type: string
 *                 nullable: true
 *                 maxLength: 1048576
 *                 description: Markdown content of the page
 *                 example: "# Agenda"
 *               parentId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of the new parent page (null to make it a root page)
 *                 example: "1357158568008091265"
 *               fromCollab:
 *                 type: boolean
 *                 description: Set by co-editing clients sending the markdown snapshot of the page's live document. Without it, a content change replaces the live document (connected clients rebuild it from the new content).
 *                 example: false
 *     responses:
 *       200:
 *         description: Page updated successfully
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

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  PARENT_PAGE_NOT_FOUND: {
    parentPageNotFound: 'Parent page not found',
  },
  PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT: {
    parentPageMustNotBePageItselfOrDescendant:
      'Parent page must not be the page itself or one of its descendants',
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
    content: {
      type: 'string',
      maxLength: 1048576,
      allowNull: true,
    },
    parentId: {
      ...idInput,
      allowNull: true,
    },
    fromCollab: {
      type: 'boolean',
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    parentPageNotFound: {
      responseType: 'notFound',
    },
    parentPageMustNotBePageItselfOrDescendant: {
      responseType: 'unprocessableEntity',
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

    const values = _.pick(inputs, ['position', 'name', 'content']);

    if (!_.isUndefined(inputs.parentId) && inputs.parentId !== page.parentId) {
      if (inputs.parentId === null || !page.parentId) {
        // Changes which pages are roots, and so the memberships
        const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

        if (!isManager) {
          throw Errors.NOT_ENOUGH_RIGHTS;
        }
      }

      if (inputs.parentId === null) {
        values.parent = null;
      } else {
        if (inputs.parentId === page.id) {
          throw Errors.PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT;
        }

        const parent = await Page.qm.getOneById(inputs.parentId, {
          projectId: page.projectId,
        });

        if (!parent) {
          throw Errors.PARENT_PAGE_NOT_FOUND;
        }

        const parentAccess = await sails.helpers.pages.getAccess(parent, currentUser);

        if (!parentAccess) {
          throw Errors.PARENT_PAGE_NOT_FOUND; // Forbidden
        }

        const descendants = await Page.qm.getDescendantsByIds(page.id);

        if (descendants.some((descendant) => descendant.id === parent.id)) {
          throw Errors.PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT;
        }

        if (parentAccess !== Page.Accesses.EDITOR) {
          throw Errors.NOT_ENOUGH_RIGHTS;
        }

        values.parent = parent;
      }
    }

    page = await sails.helpers.pages.updateOne.with({
      values,
      project,
      rootPage,
      record: page,
      actorUser: currentUser,
      request: this.req,
    });

    if (!page) {
      throw Errors.PAGE_NOT_FOUND;
    }

    if (!_.isUndefined(values.content) && !inputs.fromCollab) {
      // Content replaced outside of co-editing: the live document is rebuilt from it
      await sails.helpers.pageCollab.resetDoc(page.id);
    }

    return {
      item: page,
    };
  },
};
