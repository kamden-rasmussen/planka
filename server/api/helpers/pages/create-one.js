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
    rootPage: {
      type: 'ref',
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
    const { values } = inputs;
    const { parent, ...restValues } = values;

    const position = await sails.helpers.pages.insertAmongSiblings.with({
      projectId: inputs.project.id,
      parentId: parent ? parent.id : null,
      position: values.position,
      rootPage: inputs.rootPage,
    });

    // The creator of a root page becomes its editor member
    const { page, pageMembership } = await Page.qm.createOne(
      {
        ...restValues,
        position,
        projectId: inputs.project.id,
        parentId: parent ? parent.id : null,
        createdById: inputs.actorUser.id,
        updatedById: inputs.actorUser.id,
      },
      {
        user: parent ? undefined : inputs.actorUser,
      },
    );

    const rootPage = parent ? inputs.rootPage : page;
    const userIds = await sails.helpers.pages.getAccessorUserIds(rootPage);

    const messages = [
      {
        event: 'pageCreate',
        data: {
          item: page,
        },
      },
    ];

    if (pageMembership) {
      messages.push({
        event: 'pageMembershipCreate',
        data: {
          item: pageMembership,
        },
      });
    }

    await sails.helpers.pages.broadcast.with({
      userIds,
      messages,
      rootPageIds: [rootPage.id],
      request: inputs.request,
    });

    const webhooks = await Webhook.qm.getAll();

    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.PAGE_CREATE,
      buildData: () => ({
        item: page,
        included: {
          projects: [inputs.project],
        },
      }),
      user: inputs.actorUser,
    });

    return {
      page,
      pageMembership,
    };
  },
};
