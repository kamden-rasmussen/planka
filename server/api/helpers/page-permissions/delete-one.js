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
    const prevSnapshot = await sails.helpers.pages.getAccessSnapshot(inputs.page.projectId);

    const pagePermission = await PagePermission.qm.deleteOne(inputs.record.id);

    if (pagePermission) {
      // Sent to the users who could read the page, so the removed user is notified too
      await sails.helpers.pages.broadcastToReaders.with({
        readerUserIdsByPageId: prevSnapshot.readerUserIdsByPageId,
        messages: [
          {
            pageId: inputs.page.id,
            event: 'pagePermissionDelete',
            data: {
              item: pagePermission,
            },
          },
        ],
        request: inputs.request,
      });

      const snapshot = await sails.helpers.pages.getAccessSnapshot(inputs.page.projectId);

      await sails.helpers.pages.broadcastAccessChanges.with({
        before: prevSnapshot,
        after: snapshot,
      });

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.PAGE_PERMISSION_DELETE,
        buildData: () => ({
          item: pagePermission,
          included: {
            projects: [inputs.project],
            pages: [inputs.page],
          },
        }),
        user: inputs.actorUser,
      });
    }

    return pagePermission;
  },
};
