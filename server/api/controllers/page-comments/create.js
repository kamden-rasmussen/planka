/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{pageId}/comments:
 *   post:
 *     summary: Create page comment
 *     description: Adds a comment on a page, a reply to a comment (with parentId), or a suggested change (a comment with suggestedText). Requires the comment right on the page.
 *     tags:
 *       - Page Comments
 *     operationId: createPageComment
 *     parameters:
 *       - name: pageId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               parentId:
 *                 type: string
 *                 description: ID of the comment to reply to
 *               body:
 *                 type: string
 *                 maxLength: 10000
 *                 description: Required, except for a suggested change
 *               quotedText:
 *                 type: string
 *                 maxLength: 10000
 *               suggestedText:
 *                 type: string
 *                 maxLength: 10000
 *               anchor:
 *                 type: object
 *     responses:
 *       200:
 *         description: Page comment created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/PageComment'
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

const MAX_LENGTH = 10000;

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  PARENT_NOT_FOUND: {
    parentNotFound: 'Parent comment not found',
  },
  INVALID_COMMENT: {
    invalidComment: 'Invalid comment',
  },
};

module.exports = {
  inputs: {
    pageId: {
      ...idInput,
      required: true,
    },
    parentId: idInput,
    // Optional for a suggested change, whose replacement text says it all
    body: {
      type: 'string',
      defaultsTo: '',
      maxLength: MAX_LENGTH,
    },
    quotedText: {
      type: 'string',
      maxLength: MAX_LENGTH,
    },
    suggestedText: {
      type: 'string',
      maxLength: MAX_LENGTH,
      allowNull: true,
    },
    anchor: {
      type: 'json',
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    parentNotFound: {
      responseType: 'notFound',
    },
    invalidComment: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(inputs.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    if (!permissions.canComment) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    if (!inputs.body.trim() && !_.isString(inputs.suggestedText)) {
      throw Errors.INVALID_COMMENT;
    }

    let values;

    if (inputs.parentId) {
      // A reply: to a top-level comment of the same page, no anchor of its own
      const parent = await PageComment.qm.getOneById(inputs.parentId);

      if (!parent || parent.pageId !== page.id || parent.parentId) {
        throw Errors.PARENT_NOT_FOUND;
      }

      values = {
        parentId: parent.id,
        body: inputs.body,
      };
    } else {
      // A suggestion replaces the quoted text, so it needs an anchor
      if (!inputs.anchor || (_.isString(inputs.suggestedText) && !inputs.quotedText)) {
        throw Errors.INVALID_COMMENT;
      }

      values = {
        body: inputs.body,
        quotedText: inputs.quotedText || null,
        suggestedText: _.isString(inputs.suggestedText) ? inputs.suggestedText : null,
        anchor: inputs.anchor,
      };
    }

    const pageComment = await PageComment.qm.createOne({
      ...values,
      pageId: page.id,
      userId: currentUser.id,
    });

    await sails.helpers.pageComments.broadcast.with({
      page,
      event: 'pageCommentCreate',
      data: {
        item: pageComment,
        included: {
          users: sails.helpers.users.presentMany([currentUser], currentUser),
        },
      },
      request: this.req,
    });

    return {
      item: pageComment,
    };
  },
};
