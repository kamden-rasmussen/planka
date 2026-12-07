/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{sheetId}/permissions:
 *   post:
 *     summary: Grant sheet permission
 *     description: Grants a user permissions on a sheet and all of its sub-sheets. Write, delete and admin rights imply read, admin implies write and delete. Requires managing the sheet (owner, sheet admin, project manager or admin).
 *     tags:
 *       - Sheet Permissions
 *     operationId: createSheetPermission
 *     parameters:
 *       - name: sheetId
 *         in: path
 *         required: true
 *         description: ID of the sheet to grant the permission on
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
 *               - userId
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user to grant the permission to
 *                 example: "1357158568008091265"
 *               canRead:
 *                 type: boolean
 *                 default: true
 *                 description: Whether the user can read the sheet
 *               canWrite:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user can edit the sheet and create sub-sheets
 *               canDelete:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user can delete the sheet
 *               isAdmin:
 *                 type: boolean
 *                 default: false
 *                 description: Whether the user is a sheet admin
 *     responses:
 *       200:
 *         description: Sheet permission created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/SheetPermission'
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
 *       422:
 *         $ref: '#/components/responses/UnprocessableEntity'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
  USER_IS_SHEET_OWNER: {
    userIsSheetOwner: 'User is sheet owner',
  },
  USER_ALREADY_HAS_SHEET_PERMISSION: {
    userAlreadyHasSheetPermission: 'User already has sheet permission',
  },
};

module.exports = {
  inputs: {
    sheetId: {
      ...idInput,
      required: true,
    },
    userId: {
      ...idInput,
      required: true,
    },
    canRead: {
      type: 'boolean',
      defaultsTo: true,
    },
    canWrite: {
      type: 'boolean',
      defaultsTo: false,
    },
    canDelete: {
      type: 'boolean',
      defaultsTo: false,
    },
    isAdmin: {
      type: 'boolean',
      defaultsTo: false,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    sheetNotFound: {
      responseType: 'notFound',
    },
    userNotFound: {
      responseType: 'notFound',
    },
    userIsSheetOwner: {
      responseType: 'unprocessableEntity',
    },
    userAlreadyHasSheetPermission: {
      responseType: 'conflict',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { sheet, project } = await sails.helpers.sheets
      .getPathToProjectById(inputs.sheetId)
      .intercept('pathNotFound', () => Errors.SHEET_NOT_FOUND);

    const permissions = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    if (!permissions.canManage) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const user = await User.qm.getOneById(inputs.userId, {
      withDeactivated: false,
    });

    if (!user) {
      throw Errors.USER_NOT_FOUND;
    }

    // The owner already has every right
    if (user.id === sheet.ownerUserId) {
      throw Errors.USER_IS_SHEET_OWNER;
    }

    const sheetPermission = await sails.helpers.sheetPermissions.createOne
      .with({
        project,
        values: {
          ..._.pick(inputs, ['canRead', 'canWrite', 'canDelete', 'isAdmin']),
          sheet,
          user,
        },
        actorUser: currentUser,
        request: this.req,
      })
      .intercept('userAlreadyHasSheetPermission', () => Errors.USER_ALREADY_HAS_SHEET_PERMISSION);

    return {
      item: sheetPermission,
    };
  },
};
