/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /projects/{projectId}/sheets:
 *   post:
 *     summary: Create sheet
 *     description: Creates a sheet in a project. Requires being an admin, a project manager or a member of a board of the project. The creator becomes the owner. With `templateSheetId` (a sheet the user can read) the sheet starts with the columns of the template, and with its rows too if `includeRows` is set.
 *     tags:
 *       - Sheets
 *     operationId: createSheet
 *     parameters:
 *       - name: projectId
 *         in: path
 *         required: true
 *         description: ID of the project to create the sheet in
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
 *                 description: Position of the sheet among the sheets of the project
 *                 example: 65536
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name/title of the sheet
 *                 example: Speaker schedule
 *               boardId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of a board of the project to file the sheet under
 *                 example: "1357158568008091268"
 *               templateSheetId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of a sheet to copy the columns (and optionally the rows) from
 *                 example: "1357158568008091269"
 *               includeRows:
 *                 type: boolean
 *                 description: Whether to copy the rows of the template too
 *                 example: false
 *     responses:
 *       200:
 *         description: Sheet created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *                 - included
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Sheet'
 *                 included:
 *                   type: object
 *                   required:
 *                     - sheetPermissions
 *                   properties:
 *                     sheetPermissions:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/SheetPermission'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       422:
 *         $ref: '#/components/responses/UnprocessableEntity'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
  TEMPLATE_SHEET_NOT_FOUND: {
    templateSheetNotFound: 'Template sheet not found',
  },
  BOARD_MUST_BE_IN_PROJECT: {
    boardMustBeInProject: 'Board must be a board of the project',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PARENT_SHEET_NOT_FOUND: {
    parentSheetNotFound: 'Parent sheet not found',
  },
  INVALID_TAB: {
    invalidTab: 'A tab needs the sheet it belongs to (not a tab), and has no board or template',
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
    boardId: {
      ...idInput,
      allowNull: true,
    },
    // With a board: whether the members of the board can edit the sheet. On unless told so.
    boardMembersCanWrite: {
      type: 'boolean',
    },
    templateSheetId: {
      ...idInput,
      allowNull: true,
    },
    includeRows: {
      type: 'boolean',
    },
    // A tab of the sheet `parentId`
    isTab: {
      type: 'boolean',
    },
    parentId: {
      ...idInput,
      allowNull: true,
    },
  },

  exits: {
    projectNotFound: {
      responseType: 'notFound',
    },
    templateSheetNotFound: {
      responseType: 'notFound',
    },
    boardMustBeInProject: {
      responseType: 'unprocessableEntity',
    },
    notEnoughRights: {
      responseType: 'forbidden',
    },
    parentSheetNotFound: {
      responseType: 'notFound',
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

    const values = _.pick(inputs, ['position', 'name']);

    if (inputs.isTab || inputs.parentId) {
      if (!inputs.isTab || !inputs.parentId || inputs.boardId || inputs.templateSheetId) {
        throw Errors.INVALID_TAB;
      }

      const parent = await Sheet.qm.getOneById(inputs.parentId, {
        projectId: project.id,
      });

      if (!parent) {
        throw Errors.PARENT_SHEET_NOT_FOUND;
      }

      const permissions = await sails.helpers.sheets.getPermissions.with({
        sheet: parent,
        user: currentUser,
      });

      if (!permissions.canRead) {
        throw Errors.PARENT_SHEET_NOT_FOUND; // Forbidden
      }

      if (!permissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      if (parent.isTab) {
        throw Errors.INVALID_TAB;
      }

      values.parentId = parent.id;
      values.isTab = true;
    } else {
      const canCreateRoot = await sails.helpers.sheets.canCreateRoot(currentUser, project.id);

      if (!canCreateRoot) {
        throw Errors.PROJECT_NOT_FOUND; // Forbidden
      }
    }

    if (inputs.boardId) {
      const board = await Board.qm.getOneById(inputs.boardId);

      if (!board || board.projectId !== project.id) {
        throw Errors.BOARD_MUST_BE_IN_PROJECT;
      }

      values.boardId = board.id;
      values.boardMembersCanWrite = _.isUndefined(inputs.boardMembersCanWrite)
        ? true
        : inputs.boardMembersCanWrite;
    }

    let template = null;

    if (inputs.templateSheetId) {
      template = await Sheet.qm.getOneById(inputs.templateSheetId);

      if (!template) {
        throw Errors.TEMPLATE_SHEET_NOT_FOUND;
      }

      const { canRead } = await sails.helpers.sheets.getPermissions.with({
        sheet: template,
        user: currentUser,
      });

      if (!canRead) {
        throw Errors.TEMPLATE_SHEET_NOT_FOUND; // Forbidden
      }
    }

    const sheet = await sails.helpers.sheets.createOne.with({
      project,
      values: {
        ...values,
        template,
        includeRows: !!inputs.includeRows,
      },
      actorUser: currentUser,
      request: this.req,
    });

    return {
      item: sheet,
      included: {
        sheetPermissions: [],
      },
    };
  },
};
