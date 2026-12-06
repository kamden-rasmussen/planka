/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-memberships/{id}:
 *   patch:
 *     summary: Update page membership
 *     description: Updates the role of a page membership. Requires being a project manager or an admin.
 *     tags:
 *       - Page Memberships
 *     operationId: updatePageMembership
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page membership to update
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
 *               role:
 *                 type: string
 *                 enum: [editor, viewer]
 *                 description: Role of the user in the page
 *                 example: viewer
 *     responses:
 *       200:
 *         description: Page membership updated successfully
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
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  PAGE_MEMBERSHIP_NOT_FOUND: {
    pageMembershipNotFound: 'Page membership not found',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    role: {
      type: 'string',
      isIn: Object.values(PageMembership.Roles),
    },
  },

  exits: {
    notEnoughRights: {
      responseType: 'forbidden',
    },
    pageMembershipNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    let pageMembership = await PageMembership.qm.getOneById(inputs.id);

    if (!pageMembership) {
      throw Errors.PAGE_MEMBERSHIP_NOT_FOUND;
    }

    const { page, project } = await sails.helpers.pages
      .getPathToProjectById(pageMembership.pageId)
      .intercept('pathNotFound', () => Errors.PAGE_MEMBERSHIP_NOT_FOUND);

    const access = await sails.helpers.pages.getAccess(page, currentUser, page);

    if (!access) {
      throw Errors.PAGE_MEMBERSHIP_NOT_FOUND; // Forbidden
    }

    const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

    if (!isManager) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const values = _.pick(inputs, ['role']);

    pageMembership = await sails.helpers.pageMemberships.updateOne.with({
      values,
      page,
      project,
      record: pageMembership,
      actorUser: currentUser,
      request: this.req,
    });

    if (!pageMembership) {
      throw Errors.PAGE_MEMBERSHIP_NOT_FOUND;
    }

    return {
      item: pageMembership,
    };
  },
};
