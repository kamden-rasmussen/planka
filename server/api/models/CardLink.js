/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * CardLink.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     CardLink:
 *       type: object
 *       required:
 *         - id
 *         - cardId
 *         - pageId
 *         - sheetId
 *         - createdById
 *         - createdAt
 *         - updatedAt
 *       properties:
 *         id:
 *           type: string
 *           description: Unique identifier for the card link
 *           example: "1357158568008091264"
 *         cardId:
 *           type: string
 *           description: ID of the card
 *           example: "1357158568008091265"
 *         pageId:
 *           type: string
 *           nullable: true
 *           description: ID of the linked page (null when a sheet is linked)
 *           example: "1357158568008091266"
 *         sheetId:
 *           type: string
 *           nullable: true
 *           description: ID of the linked sheet (null when a page is linked)
 *           example: null
 *         target:
 *           type: object
 *           description: Summary of the linked page or sheet (name, and the names of the ancestors of a sub-page, root first). Only present in responses
 *           example: { "name": "Dec 14", "path": ["Agendas"] }
 *         createdById:
 *           type: string
 *           nullable: true
 *           description: ID of the user who created the link
 *           example: "1357158568008091267"
 *         createdAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           example: 2024-01-01T00:00:00.000Z
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           nullable: true
 *           example: 2024-01-01T00:00:00.000Z
 */

module.exports = {
  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    //  ╔═╗╔╦╗╔╗ ╔═╗╔╦╗╔═╗
    //  ║╣ ║║║╠╩╗║╣  ║║╚═╗
    //  ╚═╝╩ ╩╚═╝╚═╝═╩╝╚═╝

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    cardId: {
      model: 'Card',
      required: true,
      columnName: 'card_id',
    },
    pageId: {
      model: 'Page',
      columnName: 'page_id',
    },
    sheetId: {
      model: 'Sheet',
      columnName: 'sheet_id',
    },
    createdById: {
      model: 'User',
      columnName: 'created_by_id',
    },
  },

  tableName: 'card_link',
};
