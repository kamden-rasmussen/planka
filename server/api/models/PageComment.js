/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * PageComment.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

const Statuses = {
  OPEN: 'open',
  RESOLVED: 'resolved',
  APPLIED: 'applied',
  REJECTED: 'rejected',
};

/**
 * @swagger
 * components:
 *   schemas:
 *     PageComment:
 *       type: object
 *       required:
 *         - id
 *         - pageId
 *         - status
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the comment
 *         pageId:
 *           type: string
 *           description: ID of the page the comment is on
 *         parentId:
 *           type: string
 *           nullable: true
 *           description: ID of the comment this is a reply to (replies have no anchor)
 *         userId:
 *           type: string
 *           nullable: true
 *           description: ID of the author
 *         body:
 *           type: string
 *           description: Text of the comment (may be empty for a suggested change)
 *         quotedText:
 *           type: string
 *           nullable: true
 *           description: The page text the comment was made on
 *         suggestedText:
 *           type: string
 *           nullable: true
 *           description: Replacement for the quoted text, when the comment is a suggested change
 *         anchor:
 *           type: object
 *           nullable: true
 *           description: Opaque, client-defined position of the quoted text in the live document
 *         status:
 *           type: string
 *           enum: [open, resolved, applied, rejected]
 *           description: Resolved threads are hidden by default; a suggestion ends up applied or rejected
 *         resolvedById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who resolved, applied or rejected it
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 */

module.exports = {
  Statuses,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    body: {
      type: 'string',
      defaultsTo: '',
    },
    quotedText: {
      type: 'string',
      allowNull: true,
      columnName: 'quoted_text',
    },
    suggestedText: {
      type: 'string',
      allowNull: true,
      columnName: 'suggested_text',
    },
    anchor: {
      type: 'json',
    },
    status: {
      type: 'string',
      isIn: Object.values(Statuses),
      defaultsTo: Statuses.OPEN,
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
    parentId: {
      model: 'PageComment',
      columnName: 'parent_id',
    },
    userId: {
      model: 'User',
      columnName: 'user_id',
    },
    resolvedById: {
      model: 'User',
      columnName: 'resolved_by_id',
    },
  },

  tableName: 'page_comment',
};
