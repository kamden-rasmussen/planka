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
 *         - parentId
 *         - name
 *         - position
 *         - isTab
 *         - tabName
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
 *         boardMembersCanWrite:
 *           type: boolean
 *           description: Whether every member of the board the sheet is filed under can edit it and its tabs (read and write, not delete or manage)
 *           example: true
 *         parentId:
 *           type: string
 *           nullable: true
 *           description: ID of the sheet this sheet is a tab of (null for a sheet that is not a tab)
 *           example: "1357158568008091269"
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
 *         isTab:
 *           type: boolean
 *           description: Whether the sheet is a tab of its parent sheet (shown in the parent's tab bar, not in the sheet list)
 *           example: false
 *         tabName:
 *           type: string
 *           nullable: true
 *           description: Label of the sheet's own (first) tab, null for the default. Tabs are labelled by their name
 *           example: Budget
 *         tabPosition:
 *           type: number
 *           nullable: true
 *           description: Position of the sheet's own tab among its tabs, null when it is first. Set with `POST /sheets/{id}/tab-order`
 *           example: 131072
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
    // A tab of the parent sheet: the sheet itself is the first tab (labelled by `tabName`), its tab
    // sheets follow it, ordered by position
    isTab: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_tab',
    },
    tabName: {
      type: 'string',
      isNotEmptyString: true,
      allowNull: true,
      columnName: 'tab_name',
    },
    tabPosition: {
      type: 'number',
      allowNull: true,
      columnName: 'tab_position',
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
    parentId: {
      model: 'Sheet',
      columnName: 'parent_id',
    },
    boardId: {
      model: 'Board',
      columnName: 'board_id',
    },
    boardMembersCanWrite: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'board_members_can_write',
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
