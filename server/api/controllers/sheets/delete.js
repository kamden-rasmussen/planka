/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets/{id}:
 *   delete:
 *     summary: Delete sheet
 *     description: Deletes a sheet with all of its sub-sheets and their permissions. Requires delete access to the sheet.
 *     tags:
 *       - Sheets
 *     operationId: deleteSheet
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the sheet to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Sheet deleted successfully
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
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  SHEET_NOT_FOUND: {
    sheetNotFound: 'Sheet not found',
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
    sheetNotFound: {
      responseType: 'notFound',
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

    if (!permissions.canDelete) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    sheet = await sails.helpers.sheets.deleteOne.with({
      project,
      record: sheet,
      actorUser: currentUser,
      request: this.req,
    });

    if (!sheet) {
      throw Errors.SHEET_NOT_FOUND;
    }

    return {
      item: sheet,
    };
  },
};
