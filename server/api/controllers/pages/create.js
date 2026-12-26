/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /projects/{projectId}/pages:
 *   post:
 *     summary: Create page
 *     description: Creates a page within a project. The creator becomes the owner of the page. Creating a root page requires being an admin, a project manager or a member of a board of the project. Creating a sub-page requires write access to the parent page.
 *     tags:
 *       - Pages
 *     operationId: createPage
 *     parameters:
 *       - name: projectId
 *         in: path
 *         required: true
 *         description: ID of the project to create the page in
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
 *               - position
 *               - name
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
 *               parentId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of the parent page (omit or null for a root page)
 *                 example: "1357158568008091265"
 *               content:
 *                 type: string
 *                 nullable: true
 *                 maxLength: 1048576
 *                 description: Markdown content of the page
 *                 example: "# Agenda"
 *               boardId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of a board of the project to file a root page under (not allowed for sub-pages)
 *                 example: "1357158568008091268"
 *               boardMembersCanWrite:
 *                 type: boolean
 *                 description: With a board, whether every member of the board can edit the page (read, comment and write). Defaults to true.
 *     responses:
 *       200:
 *         description: Page created successfully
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
  INVALID_TAB: {
    invalidTab: 'A tab needs the page it belongs to, which must not be a tab',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
  PARENT_PAGE_NOT_FOUND: {
    parentPageNotFound: 'Parent page not found',
  },
  BOARD_MUST_BE_IN_PROJECT: {
    boardMustBeInProject: 'Board must be a board of the project, and only root pages can have one',
  },
};

module.exports = {
  inputs: {
    projectId: {
      ...idInput,
      required: true,
    },
    position: {
      type: 'number',
      min: 0,
      required: true,
    },
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
      required: true,
    },
    parentId: {
      ...idInput,
      allowNull: true,
    },
    content: {
      type: 'string',
      maxLength: 1048576,
      allowNull: true,
    },
    boardId: {
      ...idInput,
      allowNull: true,
    },
    // A tab of the page `parentId`
    isTab: {
      type: 'boolean',
    },
    // Root page under a board: whether the members of the board can edit it. On unless told so.
    boardMembersCanWrite: {
      type: 'boolean',
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    projectNotFound: {
      responseType: 'notFound',
    },
    parentPageNotFound: {
      responseType: 'notFound',
    },
    boardMustBeInProject: {
      responseType: 'unprocessableEntity',
    },
    invalidTab: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const project = await Project.qm.getOneById(inputs.projectId);

    if (!project) {
      throw Errors.PROJECT_NOT_FOUND;
    }

    let parent = null;

    if (inputs.parentId) {
      parent = await Page.qm.getOneById(inputs.parentId, {
        projectId: project.id,
      });

      if (!parent) {
        throw Errors.PARENT_PAGE_NOT_FOUND;
      }

      const permissions = await sails.helpers.pages.getPermissions.with({
        page: parent,
        user: currentUser,
      });

      if (!permissions.canRead) {
        throw Errors.PARENT_PAGE_NOT_FOUND; // Forbidden
      }

      if (!permissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      // Tabs have no tabs and no sub-pages
      if (parent.isTab) {
        throw Errors.INVALID_TAB;
      }
    } else {
      if (inputs.isTab) {
        throw Errors.INVALID_TAB;
      }

      const canCreateRoot = await sails.helpers.pages.canCreateRoot(currentUser, project.id);

      if (!canCreateRoot) {
        throw Errors.PROJECT_NOT_FOUND; // Forbidden
      }
    }

    const values = _.pick(inputs, ['position', 'name', 'content']);

    if (inputs.isTab) {
      values.isTab = true;
    }

    if (inputs.boardId) {
      if (parent) {
        throw Errors.BOARD_MUST_BE_IN_PROJECT;
      }

      const board = await Board.qm.getOneById(inputs.boardId);

      if (!board || board.projectId !== project.id) {
        throw Errors.BOARD_MUST_BE_IN_PROJECT;
      }

      values.boardId = board.id;
      values.boardMembersCanWrite = _.isUndefined(inputs.boardMembersCanWrite)
        ? true
        : inputs.boardMembersCanWrite;
    }

    const page = await sails.helpers.pages.createOne.with({
      project,
      values: {
        ...values,
        parent,
      },
      actorUser: currentUser,
      request: this.req,
    });

    return {
      item: page,
    };
  },
};
