/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * PagePermission.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     PagePermission:
 *       type: object
 *       required:
 *         - id
 *         - pageId
 *         - userId
 *         - canRead
 *         - canComment
 *         - canWrite
 *         - canDelete
 *         - isAdmin
 *         - createdAt
 *         - updatedAt
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the page permission
 *           example: "1357158568008091264"
 *         pageId:
 *           type: string
 *           description: ID of the page the permission is granted on (it applies to the whole subtree)
 *           example: "1357158568008091265"
 *         userId:
 *           type: string
 *           description: ID of the user the permission is granted to
 *           example: "1357158568008091266"
 *         canRead:
 *           type: boolean
 *           description: Whether the user can read the page (implied by every other right)
 *           example: true
 *         canComment:
 *           type: boolean
 *           description: Whether the user can comment on the page and suggest changes (implied by write, delete and admin rights)
 *           example: false
 *         canWrite:
 *           type: boolean
 *           description: Whether the user can edit the page and create sub-pages
 *           example: true
 *         canDelete:
 *           type: boolean
 *           description: Whether the user can delete the page
 *           example: false
 *         isAdmin:
 *           type: boolean
 *           description: Whether the user is a page admin (manages the permissions, and has every other right)
 *           example: false
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the page permission was created
 *           example: 2024-01-01T00:00:00.000Z
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           description: When the page permission was last updated
 *           example: 2024-01-01T00:00:00.000Z
 */

// Write, delete and admin rights imply comment, comment implies read, admin implies write and delete.
const normalizeValues = (values) => {
  const result = { ...values };

  if (result.isAdmin) {
    result.canWrite = true;
    result.canDelete = true;
  }

  if (result.canWrite || result.canDelete || result.isAdmin) {
    result.canComment = true;
  }

  if (result.canComment) {
    result.canRead = true;
  }

  return result;
};

module.exports = {
  normalizeValues,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    canRead: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'can_read',
    },
    canComment: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'can_comment',
    },
    canWrite: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'can_write',
    },
    canDelete: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'can_delete',
    },
    isAdmin: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_admin',
    },

    //  ╔═╗╔╦╗╔╗ ╔═╗╔╦╗╔═╗
    //  ║╣ ║║║╠╩╗║╣  ║║╚═╗
    //  ╚═╝╩ ╩╚═╝╚═╝═╩╝╚═╝

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    pageId: {
      model: 'Page',
      required: true,
      columnName: 'page_id',
    },
    userId: {
      model: 'User',
      required: true,
      columnName: 'user_id',
    },
  },

  tableName: 'page_permission',
};
