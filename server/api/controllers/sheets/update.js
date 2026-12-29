/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}:
 *   patch:
 *     summary: Update sheet
 *     description: Updates a sheet. Requires write access to change the name, the position or the data, and manage rights (owner, admin grant or project manager) to file the sheet under another board or to transfer its ownership. `data` is the JSON snapshot of the sheet, `{ columns: [{ id, name, type, width, options }], rows: [{ id, cells: { [columnId]: value } }] }`, validated per column type (422 if invalid). Clients send it with `fromCollab` and the `docSnapshot` of the Yjs document it was serialized from; a snapshot older than the server's document is ignored (the response is 200 and the data is left unchanged). Without `fromCollab` the live document is rebuilt from the data.
 *     tags:
 *       - Sheets
 *     operationId: updateSheet
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet to update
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
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name/title of the sheet
 *               position:
 *                 type: number
 *                 minimum: 0
 *                 description: Position of the sheet among the sheets of the project
 *               boardId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of the board of the project the sheet is filed under (null for none)
 *               ownerUserId:
 *                 type: string
 *                 description: ID of the user to transfer the ownership to
 *               data:
 *                 type: object
 *                 description: JSON snapshot of the sheet
 *                 properties:
 *                   columns:
 *                     type: array
 *                     items:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         name:
 *                           type: string
 *                         type:
 *                           type: string
 *                           enum: [text, number, date, checkbox, select, person]
 *                         width:
 *                           type: number
 *                         options:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                               name:
 *                                 type: string
 *                               color:
 *                                 type: string
 *                   rows:
 *                     type: array
 *                     items:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         cells:
 *                           type: object
 *                           description: Values by column id (text string, number, ISO `YYYY-MM-DD` date, boolean, option id or user id; null for empty)
 *               fromCollab:
 *                 type: boolean
 *                 description: The data was serialized from the co-edited document
 *               docSnapshot:
 *                 type: string
 *                 description: Base64 Yjs snapshot of the document `data` was serialized from
 *     responses:
 *       200:
 *         description: Sheet updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Sheet'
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
const sheetCollab = require('../../../utils/sheet-collab');
const sheetRecalc = require('../../../utils/sheet-recalc');
const { validateSnapshot } = require('../../../utils/sheet-data');

const Errors = {
  INVALID_TAB: {
    invalidTab: 'A tab has no tab name and no board of its own',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
  },
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
  BOARD_MUST_BE_IN_PROJECT: {
    boardMustBeInProject: 'Board must be a board of the project',
  },
  INVALID_DATA: (message) => ({
    invalidData: message,
  }),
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
    // Label of the sheet's own (first) tab, not for a tab
    tabName: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
      allowNull: true,
    },
    boardId: {
      ...idInput,
      allowNull: true,
    },
    ownerUserId: idInput,
    // Whether the members of the board of the sheet can edit it
    boardMembersCanWrite: {
      type: 'boolean',
    },
    data: {
      type: 'json',
    },
    fromCollab: {
      type: 'boolean',
    },
    // Base64 Yjs snapshot (state vector and delete set) of the document `data` was serialized
    // from. With `fromCollab`, a snapshot older than the server's document is not stored.
    docSnapshot: {
      type: 'string',
      maxLength: 1048576,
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
    boardMustBeInProject: {
      responseType: 'unprocessableEntity',
    },
    invalidData: {
      responseType: 'unprocessableEntity',
    },
    invalidTab: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const pathToProject = await sails.helpers.sheets
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.SHEET_NOT_FOUND);

    let { sheet } = pathToProject;
    const { project } = pathToProject;

    const permissions = await sails.helpers.sheets.getPermissions.with({
      sheet,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.SHEET_NOT_FOUND; // Forbidden
    }

    const values = _.pick(inputs, ['position', 'name', 'tabName', 'data']);

    // A tab is labelled by its name and follows the board of its sheet
    if (sheet.isTab && (!_.isUndefined(values.tabName) || !_.isUndefined(inputs.boardId))) {
      throw Errors.INVALID_TAB;
    }

    if (!_.isEmpty(values)) {
      if (!permissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    if (!_.isUndefined(values.data)) {
      const message = validateSnapshot(values.data);

      if (message) {
        throw Errors.INVALID_DATA(message);
      }
    }

    let isStale = false;

    if (inputs.fromCollab && !_.isUndefined(values.data) && inputs.docSnapshot) {
      const isCurrent = await sheetCollab.isSnapshotCurrent(sheet.id, inputs.docSnapshot);

      if (!isCurrent) {
        // Serialized from a document the server has moved past: a newer snapshot will follow
        delete values.data;
        isStale = true;
      }
    }

    if (
      isStale &&
      _.isEmpty(values) &&
      _.isUndefined(inputs.boardId) &&
      _.isUndefined(inputs.ownerUserId)
    ) {
      return {
        item: sheet,
      };
    }

    if (!_.isUndefined(inputs.ownerUserId) && inputs.ownerUserId !== sheet.ownerUserId) {
      const isManager = await sails.helpers.sheets.isManager(currentUser, project.id);

      if (!permissions.isOwner && !isManager) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      const user = await User.qm.getOneById(inputs.ownerUserId, {
        withDeactivated: false,
      });

      if (!user) {
        throw Errors.USER_NOT_FOUND;
      }

      values.ownerUserId = user.id;
    }

    if (!_.isUndefined(inputs.boardId)) {
      if (!permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      if (inputs.boardId === null) {
        values.boardId = null;
      } else {
        const board = await Board.qm.getOneById(inputs.boardId);

        if (!board || board.projectId !== project.id) {
          throw Errors.BOARD_MUST_BE_IN_PROJECT;
        }

        values.boardId = board.id;
      }
    }

    if (
      !_.isUndefined(inputs.boardMembersCanWrite) &&
      inputs.boardMembersCanWrite !== sheet.boardMembersCanWrite
    ) {
      if (sheet.isTab) {
        throw Errors.INVALID_TAB;
      }

      if (!permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      values.boardMembersCanWrite = inputs.boardMembersCanWrite;
    }

    sheet = await sails.helpers.sheets.updateOne.with({
      values,
      project,
      record: sheet,
      actorUser: currentUser,
      request: this.req,
    });

    if (!sheet) {
      throw Errors.SHEET_NOT_FOUND;
    }

    if (!_.isUndefined(values.data) && !inputs.fromCollab) {
      // Data replaced outside of co-editing: the live document is rebuilt from it
      await sails.helpers.sheetCollab.resetDoc(sheet.id);
    }

    // Formulas name tabs
    if (!_.isUndefined(values.name) || !_.isUndefined(values.tabName)) {
      sheetRecalc.schedule(sheet.id).catch((error) => sails.log.error(error));
    }

    return {
      item: sheet,
    };
  },
};
