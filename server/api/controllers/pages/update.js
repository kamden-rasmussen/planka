/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{id}:
 *   patch:
 *     summary: Update page
 *     description: Updates a page, moves it to another parent or transfers its ownership. Editing and moving require write access to the page (and to the new parent). The new parent must be in the same project, and must not be the page itself or one of its descendants. Moving a page to another page tree (or making it a root page) also requires managing the page, and making it a root page the right to create root pages. Transferring the ownership requires being the owner (of the page or of an ancestor), a project manager or an admin.
 *     tags:
 *       - Pages
 *     operationId: updatePage
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page to update
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               position:
 *                 type: number
 *                 minimum: 0
 *                 description: Position of the page among its siblings
 *                 example: 65536
 *               name:
 *                 type: string
 *                 maxLength: 1024
 *                 description: Name/title of the page
 *                 example: Meeting Notes
 *               content:
 *                 type: string
 *                 nullable: true
 *                 maxLength: 1048576
 *                 description: Markdown content of the page
 *                 example: "# Agenda"
 *               parentId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of the new parent page (null to make it a root page)
 *                 example: "1357158568008091265"
 *               boardId:
 *                 type: string
 *                 nullable: true
 *                 description: ID of a board of the project to file a root page under (null for none). Requires managing the page, and the page must be (or become) a root page. Moving a page under another page clears it.
 *                 example: "1357158568008091268"
 *               ownerUserId:
 *                 type: string
 *                 description: ID of the user to transfer the ownership to
 *                 example: "1357158568008091266"
 *               fromCollab:
 *                 type: boolean
 *                 description: Set by co-editing clients sending the markdown snapshot of the page's live document. Without it, a content change replaces the live document (connected clients rebuild it from the new content).
 *                 example: false
 *     responses:
 *       200:
 *         description: Page updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Page'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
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
const pageCollab = require('../../../utils/page-collab');

const Errors = {
  NOT_A_ROOT_PAGE: {
    notARootPage: 'Only a root page has a board access setting',
  },
  INVALID_TAB: {
    invalidTab: 'A tab stays with its page, has no tab name and no sub-pages',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  PARENT_PAGE_NOT_FOUND: {
    parentPageNotFound: 'Parent page not found',
  },
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
  BOARD_MUST_BE_IN_PROJECT: {
    boardMustBeInProject: 'Board must be a board of the project, and only root pages can have one',
  },
  PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT: {
    parentPageMustNotBePageItselfOrDescendant:
      'Parent page must not be the page itself or one of its descendants',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    position: {
      type: 'number',
      min: 0,
    },
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
    },
    content: {
      type: 'string',
      maxLength: 1048576,
      allowNull: true,
    },
    parentId: {
      ...idInput,
      allowNull: true,
    },
    boardId: {
      ...idInput,
      allowNull: true,
    },
    // Label of the page's own (first) tab, not for a tab
    tabName: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
      allowNull: true,
    },
    ownerUserId: idInput,
    // Whether the members of the board of a root page can edit it
    boardMembersCanWrite: {
      type: 'boolean',
    },
    fromCollab: {
      type: 'boolean',
    },
    // Base64 Yjs snapshot (state vector and delete set) of the document `content` was serialized
    // from. With `fromCollab`, a snapshot older than the server's document is not stored.
    docSnapshot: {
      type: 'string',
      maxLength: 1048576,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    parentPageNotFound: {
      responseType: 'notFound',
    },
    userNotFound: {
      responseType: 'notFound',
    },
    boardMustBeInProject: {
      responseType: 'unprocessableEntity',
    },
    parentPageMustNotBePageItselfOrDescendant: {
      responseType: 'unprocessableEntity',
    },
    notARootPage: {
      responseType: 'unprocessableEntity',
    },
    invalidTab: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const pathToProject = await sails.helpers.pages
      .getPathToProjectById(inputs.id)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    let { page } = pathToProject;
    const { ancestors, rootPage, project } = pathToProject;

    const permissions = await sails.helpers.pages.getPermissions.with({
      page,
      ancestors,
      user: currentUser,
    });

    if (!permissions.canRead) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const values = _.pick(inputs, ['position', 'name', 'tabName', 'content']);

    // A tab stays with its page and is labelled by its name
    if (
      page.isTab &&
      (!_.isUndefined(values.tabName) ||
        (!_.isUndefined(inputs.parentId) && inputs.parentId !== page.parentId))
    ) {
      throw Errors.INVALID_TAB;
    }

    if (!_.isEmpty(values) || !_.isUndefined(inputs.parentId) || !_.isUndefined(inputs.boardId)) {
      if (!permissions.canWrite) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    let isStale = false;

    if (inputs.fromCollab && !_.isUndefined(values.content) && inputs.docSnapshot) {
      const isCurrent = await pageCollab.isSnapshotCurrent(page.id, inputs.docSnapshot);

      if (!isCurrent) {
        // Serialized from a document the server has moved past: a newer snapshot will follow
        delete values.content;
        isStale = true;
      }
    }

    if (
      isStale &&
      _.isEmpty(values) &&
      _.isUndefined(inputs.parentId) &&
      _.isUndefined(inputs.ownerUserId)
    ) {
      return {
        item: page,
      };
    }

    if (!_.isUndefined(inputs.ownerUserId) && inputs.ownerUserId !== page.ownerUserId) {
      const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

      if (!permissions.isOwner && !isManager) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      const user = await User.qm.getOneById(inputs.ownerUserId, {
        withDeactivated: false,
      });

      if (!user) {
        throw Errors.USER_NOT_FOUND;
      }

      values.ownerUserId = user.id;
    }

    if (!_.isUndefined(inputs.parentId) && inputs.parentId !== page.parentId) {
      let nextRootPageId;

      if (inputs.parentId === null) {
        const canCreateRoot = await sails.helpers.pages.canCreateRoot(currentUser, project.id);

        if (!canCreateRoot) {
          throw Errors.NOT_ENOUGH_RIGHTS;
        }

        values.parent = null;
        nextRootPageId = page.id;
      } else {
        if (inputs.parentId === page.id) {
          throw Errors.PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT;
        }

        const parent = await Page.qm.getOneById(inputs.parentId, {
          projectId: page.projectId,
        });

        if (!parent) {
          throw Errors.PARENT_PAGE_NOT_FOUND;
        }

        // Tabs have no sub-pages
        if (parent.isTab) {
          throw Errors.INVALID_TAB;
        }

        const parentAncestors = await Page.qm.getAncestorsById(parent.id);

        const parentPermissions = await sails.helpers.pages.getPermissions.with({
          page: parent,
          ancestors: parentAncestors,
          user: currentUser,
        });

        if (!parentPermissions.canRead) {
          throw Errors.PARENT_PAGE_NOT_FOUND; // Forbidden
        }

        if (parentAncestors.some((ancestor) => ancestor.id === page.id)) {
          throw Errors.PARENT_PAGE_MUST_NOT_BE_PAGE_ITSELF_OR_DESCENDANT;
        }

        if (!parentPermissions.canWrite) {
          throw Errors.NOT_ENOUGH_RIGHTS;
        }

        values.parent = parent;
        nextRootPageId = parentAncestors.length > 0 ? _.last(parentAncestors).id : parent.id;
      }

      // Another page tree means other inherited permissions
      if (nextRootPageId !== rootPage.id && !permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    // A page that is (or becomes) a sub-page follows its root page and has no board
    const willBeRoot = _.isUndefined(inputs.parentId) ? !page.parentId : inputs.parentId === null;

    if (!willBeRoot) {
      if (inputs.boardId) {
        throw Errors.BOARD_MUST_BE_IN_PROJECT;
      }

      if (page.boardId) {
        values.boardId = null;
      }
    } else if (!_.isUndefined(inputs.boardId)) {
      if (!permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      if (inputs.boardId === null) {
        values.boardId = null;
      } else {
        const board = await Board.qm.getOneById(inputs.boardId);

        if (!board || board.projectId !== project.id) {
          throw Errors.BOARD_MUST_BE_IN_PROJECT;
        }

        values.boardId = board.id;
      }
    }

    if (
      !_.isUndefined(inputs.boardMembersCanWrite) &&
      inputs.boardMembersCanWrite !== page.boardMembersCanWrite
    ) {
      if (!willBeRoot) {
        throw Errors.NOT_A_ROOT_PAGE;
      }

      if (!permissions.canManage) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }

      values.boardMembersCanWrite = inputs.boardMembersCanWrite;
    }

    page = await sails.helpers.pages.updateOne.with({
      values,
      project,
      record: page,
      actorUser: currentUser,
      request: this.req,
    });

    if (!page) {
      throw Errors.PAGE_NOT_FOUND;
    }

    if (!_.isUndefined(values.content) && !inputs.fromCollab) {
      // Content replaced outside of co-editing: the live document is rebuilt from it
      await sails.helpers.pageCollab.resetDoc(page.id);
    }

    return {
      item: page,
    };
  },
};
