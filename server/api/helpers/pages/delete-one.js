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
    // Collected before the pages and their permissions are gone
    const { readerUserIdsByPageId } = await sails.helpers.pages.getAccessSnapshot(
      inputs.record.projectId,
    );

    const { descendants } = await sails.helpers.pages.deleteRelated(inputs.record);
    const page = await Page.qm.deleteOne(inputs.record.id);

    await sails.helpers.pageCollab.dropDocs([
      inputs.record.id,
      ...sails.helpers.utils.mapRecords(descendants),
    ]);

    if (page) {
      // Deepest pages first, so that a client never holds an orphan
      const deletedPages = [...sails.helpers.pages.sortTopDown(descendants).reverse(), page];

      await sails.helpers.pages.broadcastToReaders.with({
        readerUserIdsByPageId,
        messages: deletedPages.map((deletedPage) => ({
          pageId: deletedPage.id,
          event: 'pageDelete',
          data: {
            item: deletedPage,
          },
        })),
        request: inputs.request,
      });

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.PAGE_DELETE,
        buildData: () => ({
          item: page,
          included: {
            projects: [inputs.project],
            pages: descendants,
          },
        }),
        user: inputs.actorUser,
      });
    }

    return page;
  },
};
