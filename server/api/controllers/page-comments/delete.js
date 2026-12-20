/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-comments/{id}:
 *   delete:
 *     summary: Delete page comment
 *     description: Deletes a comment and its replies. Allowed for the author (while they can comment) and for users with the write right on the page.
 *     tags:
 *       - Page Comments
 *     operationId: deletePageComment
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Page comment deleted successfully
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
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_COMMENT_NOT_FOUND: {
    pageCommentNotFound: 'Page comment not found',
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
    pageCommentNotFound: {
      responseType: 'notFound',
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

    const isOwnComment = pageComment.userId === currentUser.id && permissions.canComment;

    if (!isOwnComment && !permissions.canWrite) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const replies = await PageComment.qm.getByParentId(pageComment.id);

    if (replies.length > 0) {
      await PageComment.qm.delete({ parentId: pageComment.id });
    }

    const deletedPageComment = await PageComment.qm.deleteOne(pageComment.id);

    if (!deletedPageComment) {
      throw Errors.PAGE_COMMENT_NOT_FOUND;
    }

    await sails.helpers.pageComments.broadcast.with({
      page,
      event: 'pageCommentDelete',
      data: {
        item: deletedPageComment,
        replyIds: sails.helpers.utils.mapRecords(replies),
      },
      request: this.req,
    });

    return {
      item: deletedPageComment,
    };
  },
};
