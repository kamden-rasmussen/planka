/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    values: {
      type: 'ref',
      required: true,
    },
    project: {
      type: 'ref',
      required: true,
    },
    actorUser: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  exits: {
    userAlreadyPageMember: {},
  },

  async fn(inputs) {
    const { values } = inputs;

    // values.page is always a root page
    const hadAccess = await sails.helpers.pages.isManager(values.user, values.page.projectId);

    let pageMembership;
    try {
      pageMembership = await PageMembership.qm.createOne({
        role: values.role,
        pageId: values.page.id,
        userId: values.user.id,
      });
    } catch (error) {
      if (error.code === 'E_UNIQUE') {
        throw 'userAlreadyPageMember';
      }

      throw error;
    }

    if (!hadAccess) {
      // Fill in the tree of the new member
      const descendants = await Page.qm.getDescendantsByIds(values.page.id);

      await sails.helpers.pages.broadcast.with({
        userIds: [pageMembership.userId],
        messages: [values.page, ...sails.helpers.pages.sortTopDown(descendants)].map((page) => ({
          event: 'pageCreate',
          data: {
            item: page,
          },
        })),
      });
    }

    const userIds = await sails.helpers.pages.getAccessorUserIds(values.page);

    await sails.helpers.pages.broadcast.with({
      userIds,
      rootPageIds: [values.page.id],
      messages: [
        {
          event: 'pageMembershipCreate',
          data: {
            item: pageMembership,
            included: {
              users: [sails.helpers.users.presentOne(values.user, {})],
            },
          },
        },
      ],
      request: inputs.request,
    });

    return pageMembership;
  },
};
