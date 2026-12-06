/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /page-memberships/{id}:
 *   delete:
 *     summary: Delete page membership
 *     description: Removes a user from a page. Requires being a project manager or an admin, or being the member (leaving the page).
 *     tags:
 *       - Page Memberships
 *     operationId: deletePageMembership
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the page membership to delete
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     responses:
 *       200:
 *         description: Page membership deleted successfully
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

    if (pageMembership.userId !== currentUser.id) {
      const access = await sails.helpers.pages.getAccess(page, currentUser, page);

      if (!access) {
        throw Errors.PAGE_MEMBERSHIP_NOT_FOUND; // Forbidden
      }

      const isManager = await sails.helpers.pages.isManager(currentUser, project.id);

      if (!isManager) {
        throw Errors.NOT_ENOUGH_RIGHTS;
      }
    }

    const user = await User.qm.getOneById(pageMembership.userId);

    pageMembership = await sails.helpers.pageMemberships.deleteOne.with({
      user,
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
