/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages/{pageId}/memberships:
 *   post:
 *     summary: Add user to page
 *     description: Adds a user to a root page (and so to all of its sub-pages). Requires being a project manager or an admin.
 *     tags:
 *       - Page Memberships
 *     operationId: createPageMembership
 *     parameters:
 *       - name: pageId
 *         in: path
 *         required: true
 *         description: ID of the root page to add the user to
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - role
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user to add to the page
 *                 example: "1357158568008091265"
 *               role:
 *                 type: string
 *                 enum: [editor, viewer]
 *                 description: Role of the user in the page
 *                 example: editor
 *     responses:
 *       200:
 *         description: User added to page successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/PageMembership'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       422:
 *         $ref: '#/components/responses/UnprocessableEntity'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_NOT_FOUND: {
    pageNotFound: 'Page not found',
  },
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
  PAGE_MUST_BE_ROOT: {
    pageMustBeRoot: 'Page must be root',
  },
  USER_ALREADY_PAGE_MEMBER: {
    userAlreadyPageMember: 'User already page member',
  },
};

module.exports = {
  inputs: {
    pageId: {
      ...idInput,
      required: true,
    },
    userId: {
      ...idInput,
      required: true,
    },
    role: {
      type: 'string',
      isIn: Object.values(PageMembership.Roles),
      required: true,
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageNotFound: {
      responseType: 'notFound',
    },
    userNotFound: {
      responseType: 'notFound',
    },
    pageMustBeRoot: {
      responseType: 'unprocessableEntity',
    },
    userAlreadyPageMember: {
      responseType: 'conflict',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { page, rootPage, project } = await sails.helpers.pages
      .getPathToProjectById(inputs.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_NOT_FOUND);

    const access = await sails.helpers.pages.getAccess(page, currentUser, rootPage);

    if (!access) {
      throw Errors.PAGE_NOT_FOUND; // Forbidden
    }

    const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

    if (!isManager) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    if (page.parentId) {
      throw Errors.PAGE_MUST_BE_ROOT;
    }

    const user = await User.qm.getOneById(inputs.userId, {
      withDeactivated: false,
    });

    if (!user) {
      throw Errors.USER_NOT_FOUND;
    }

    const pageMembership = await sails.helpers.pageMemberships.createOne
      .with({
        project,
        values: {
          page,
          user,
          role: inputs.role,
        },
        actorUser: currentUser,
        request: this.req,
      })
      .intercept('userAlreadyPageMember', () => Errors.USER_ALREADY_PAGE_MEMBER);

    return {
      item: pageMembership,
    };
  },
};
