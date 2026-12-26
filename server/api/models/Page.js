/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * Page.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Page:
 *       type: object
 *       required:
 *         - id
 *         - projectId
 *         - parentId
 *         - boardId
 *         - position
 *         - name
 *         - content
 *         - openCuts
 *         - isTab
 *         - tabName
 *         - ownerUserId
 *         - createdById
 *         - updatedById
 *         - createdAt
 *         - updatedAt
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the page
 *           example: "1357158568008091264"
 *         projectId:
 *           type: string
 *           description: ID of the project the page belongs to
 *           example: "1357158568008091265"
 *         parentId:
 *           type: string
 *           nullable: true
 *           description: ID of the parent page (null for a root page)
 *           example: "1357158568008091266"
 *         boardId:
 *           type: string
 *           nullable: true
 *           description: ID of the board a root page is filed under (null for pages without a board and for sub-pages, which follow their root page)
 *           example: "1357158568008091268"
 *         boardMembersCanWrite:
 *           type: boolean
 *           description: Whether every member of the board a root page is filed under can edit it and its sub-pages (read, comment and write, not delete or manage)
 *           example: true
 *         position:
 *           type: number
 *           description: Position of the page among its siblings
 *           example: 65536
 *         name:
 *           type: string
 *           description: Name/title of the page
 *           example: Meeting Notes
 *         content:
 *           type: string
 *           nullable: true
 *           description: Markdown content of the page
 *           example: "# Agenda"
 *         isTab:
 *           type: boolean
 *           description: Whether the page is a tab of its parent page (shown in the parent's tab bar, not in the page tree)
 *           example: false
 *         tabName:
 *           type: string
 *           nullable: true
 *           description: Label of the page's own (first) tab, null for the default. Tabs are labelled by their name
 *           example: Agenda
 *         openCuts:
 *           type: array
 *           items:
 *             type: string
 *           description: Keys of the open toggles of the page, shared by everyone viewing it. A key is the path of the toggle titles from the root joined by "/", each with "#n" appended (n >= 1) when an earlier sibling has the same title
 *           example: ["Ward Business/Ordinations"]
 *         ownerUserId:
 *           type: string
 *           nullable: true
 *           description: ID of the user who owns the page (and so has every right on the page and its sub-pages)
 *           example: "1357158568008091267"
 *         createdById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who created the page
 *           example: "1357158568008091267"
 *         updatedById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who last updated the page
 *           example: "1357158568008091267"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the page was created
 *           example: 2024-01-01T00:00:00.000Z
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the page was last updated
 *           example: 2024-01-01T00:00:00.000Z
 */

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
    content: {
      type: 'string',
      allowNull: true,
    },
    // A tab of the parent page: the page itself is the first tab (labelled by `tabName`), its tab
    // pages follow it, ordered by position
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
    // Keys of the open toggles ({% cut %}) of the page, shared by everyone (see openCuts)
    openCuts: {
      type: 'json',
      defaultsTo: [],
      columnName: 'open_cuts',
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
      model: 'Page',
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

  tableName: 'page',
};
