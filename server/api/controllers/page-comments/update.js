/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-comments/{id}:
 *   patch:
 *     summary: Update page comment
 *     description: Edits a comment (its author), or changes the status of a top-level comment - resolve or reopen it, apply or reject a suggested change (requires the write right on the page).
 *     tags:
 *       - Page Comments
 *     operationId: updatePageComment
 *     parameters:
 *       - name: id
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
 *               body:
 *                 type: string
 *                 maxLength: 10000
 *               status:
 *                 type: string
 *                 enum: [open, resolved, applied, rejected]
 *     responses:
 *       200:
 *         description: Page comment updated successfully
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
  PAGE_COMMENT_NOT_FOUND: {
    pageCommentNotFound: 'Page comment not found',
  },
  INVALID_UPDATE: {
    invalidUpdate: 'Invalid update',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    body: {
      type: 'string',
      maxLength: MAX_LENGTH,
    },
    status: {
      type: 'string',
      isIn: Object.values(PageComment.Statuses),
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageCommentNotFound: {
      responseType: 'notFound',
    },
    invalidUpdate: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const pageComment = await PageComment.qm.getOneById(inputs.id);

    if (!pageComment) {
      throw Errors.PAGE_COMMENT_NOT_FOUND;
    }

    const { page, ancestors } = await sails.helpers.pages
      .getPathToProjectById(pageComment.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_COMMENT_NOT_FOUND);

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_COMMENT_NOT_FOUND; // Forbidden
    }

    const values = {};

    if (!_.isUndefined(inputs.body)) {
      // Only the author edits a comment, and only while still allowed to comment
      if (pageComment.userId !== currentUser.id || !permissions.canComment) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      if (!inputs.body.trim() && !_.isString(pageComment.suggestedText)) {
        throw Errors.INVALID_UPDATE;
      }

      values.body = inputs.body;
    }

    if (!_.isUndefined(inputs.status)) {
      // Editors and above resolve threads and apply or reject suggestions
      if (!permissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      const isSuggestion = _.isString(pageComment.suggestedText);
      const isDecision = [PageComment.Statuses.APPLIED, PageComment.Statuses.REJECTED].includes(
        inputs.status,
      );

      if (pageComment.parentId || (isDecision && !isSuggestion)) {
        throw Errors.INVALID_UPDATE;
      }

      values.status = inputs.status;
      values.resolvedById = inputs.status === PageComment.Statuses.OPEN ? null : currentUser.id;
    }

    if (_.isEmpty(values)) {
      throw Errors.INVALID_UPDATE;
    }

    const updatedPageComment = await PageComment.qm.updateOne(pageComment.id, values);

    if (!updatedPageComment) {
      throw Errors.PAGE_COMMENT_NOT_FOUND;
    }

    await sails.helpers.pageComments.broadcast.with({
      page,
      event: 'pageCommentUpdate',
      data: {
        item: updatedPageComment,
        included: {
          users: sails.helpers.users.presentMany([currentUser], currentUser),
        },
      },
      request: this.req,
    });

    return {
      item: updatedPageComment,
    };
  },
};
