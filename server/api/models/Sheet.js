/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * Sheet.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Sheet:
 *       type: object
 *       required:
 *         - id
 *         - projectId
 *         - boardId
 *         - ownerUserId
 *         - name
 *         - position
 *         - createdById
 *         - updatedById
 *         - createdAt
 *         - updatedAt
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the sheet
 *           example: "1357158568008091264"
 *         projectId:
 *           type: string
 *           description: ID of the project the sheet belongs to
 *           example: "1357158568008091265"
 *         boardId:
 *           type: string
 *           nullable: true
 *           description: ID of the board the sheet is filed under (null for sheets without a board)
 *           example: "1357158568008091268"
 *         ownerUserId:
 *           type: string
 *           nullable: true
 *           description: ID of the user who owns the sheet (and so has every right on it)
 *           example: "1357158568008091267"
 *         name:
 *           type: string
 *           description: Name/title of the sheet
 *           example: Speaker schedule
 *         position:
 *           type: number
 *           description: Position of the sheet among the sheets of the project
 *           example: 65536
 *         createdById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who created the sheet
 *           example: "1357158568008091267"
 *         updatedById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who last updated the sheet
 *           example: "1357158568008091267"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the sheet was created
 *           example: 2024-01-01T00:00:00.000Z
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the sheet was last updated
 *           example: 2024-01-01T00:00:00.000Z
 */

// The Yjs document (`yjs_state`) and its JSON snapshot (`data`) are not attributes of the model:
// they are read and written with raw queries (see the query methods), so a sheet item never
// includes them.

module.exports = {
  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    position: {
      type: 'number',
      required: true,
    },
    name: {
      type: 'string',
      required: true,
    },

    //  ╔═╗╔╦╗╔╗ ╔═╗╔╦╗╔═╗
    //  ║╣ ║║║╠╩╗║╣  ║║╚═╗
    //  ╚═╝╩ ╩╚═╝╚═╝═╩╝╚═╝

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    projectId: {
      model: 'Project',
      required: true,
      columnName: 'project_id',
    },
    boardId: {
      model: 'Board',
      columnName: 'board_id',
    },
    ownerUserId: {
      model: 'User',
      columnName: 'owner_user_id',
    },
    createdById: {
      model: 'User',
      columnName: 'created_by_id',
    },
    updatedById: {
      model: 'User',
      columnName: 'updated_by_id',
    },
  },

  tableName: 'sheet',
};
