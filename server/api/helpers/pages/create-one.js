/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The creator becomes the owner of the page.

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

  async fn(inputs) {
    const { values } = inputs;
    const { parent, ...restValues } = values;

    const position = await sails.helpers.pages.insertAmongSiblings.with({
      projectId: inputs.project.id,
      parentId: parent ? parent.id : null,
      position: values.position,
    });

    const page = await Page.qm.createOne({
      ...restValues,
      position,
      projectId: inputs.project.id,
      parentId: parent ? parent.id : null,
      ownerUserId: inputs.actorUser.id,
      createdById: inputs.actorUser.id,
      updatedById: inputs.actorUser.id,
    });

    const { readerUserIdsByPageId } = await sails.helpers.pages.getAccessSnapshot(
      inputs.project.id,
    );

    await sails.helpers.pages.broadcastToReaders.with({
      readerUserIdsByPageId,
      messages: [
        {
          pageId: page.id,
          event: 'pageCreate',
          data: {
            item: page,
          },
        },
      ],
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

    return page;
  },
};
