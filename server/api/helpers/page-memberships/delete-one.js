/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
    page: {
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

  async fn(inputs) {
    // Collected before the membership is gone, so the removed user is notified too
    const userIds = await sails.helpers.pages.getAccessorUserIds(inputs.page);

    const pageMembership = await PageMembership.qm.deleteOne(inputs.record.id);

    if (pageMembership) {
      await sails.helpers.pages.broadcast.with({
        userIds,
        rootPageIds: [inputs.page.id],
        messages: [
          {
            event: 'pageMembershipDelete',
            data: {
              item: pageMembership,
            },
          },
        ],
        request: inputs.request,
      });

      const hasAccess = await sails.helpers.pages.isManager(inputs.user, inputs.page.projectId);

      if (!hasAccess) {
        sails.sockets.removeRoomMembersFromRooms(
          `@user:${pageMembership.userId}`,
          `page:${inputs.page.id}`,
        );

        // Empty the tree of the removed member, deepest pages first
        const descendants = await Page.qm.getDescendantsByIds(inputs.page.id);

        await sails.helpers.pages.broadcast.with({
          userIds: [pageMembership.userId],
          messages: [...sails.helpers.pages.sortTopDown(descendants).reverse(), inputs.page].map(
            (page) => ({
              event: 'pageDelete',
              data: {
                item: page,
              },
            }),
          ),
        });
      }
    }

    return pageMembership;
  },
};
