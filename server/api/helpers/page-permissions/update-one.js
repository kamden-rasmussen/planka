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
    values: {
      type: 'json',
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
    const { record } = inputs;

    const prevSnapshot = await sails.helpers.pages.getAccessSnapshot(inputs.page.projectId);

    const values = _.pick(
      PagePermission.normalizeValues({
        ..._.pick(record, ['canRead', 'canComment', 'canWrite', 'canDelete', 'isAdmin']),
        ...inputs.values,
      }),
      ['canRead', 'canComment', 'canWrite', 'canDelete', 'isAdmin'],
    );

    const pagePermission = await PagePermission.qm.updateOne(record.id, values);

    if (pagePermission) {
      const snapshot = await sails.helpers.pages.getAccessSnapshot(inputs.page.projectId);

      const prevReaderUserIds = prevSnapshot.readerUserIdsByPageId[inputs.page.id];
      const readerUserIds = [...snapshot.readerUserIdsByPageId[inputs.page.id]].filter((userId) =>
        prevReaderUserIds.has(userId),
      );

      await sails.helpers.pages.broadcastToReaders.with({
        readerUserIdsByPageId: {
          [inputs.page.id]: readerUserIds,
        },
        messages: [
          {
            pageId: inputs.page.id,
            event: 'pagePermissionUpdate',
            data: {
              item: pagePermission,
            },
          },
        ],
        request: inputs.request,
      });

      await sails.helpers.pages.broadcastAccessChanges.with({
        before: prevSnapshot,
        after: snapshot,
      });

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.PAGE_PERMISSION_UPDATE,
        buildData: () => ({
          item: pagePermission,
          included: {
            projects: [inputs.project],
            pages: [inputs.page],
          },
        }),
        buildPrevData: () => ({
          item: record,
        }),
        user: inputs.actorUser,
      });
    }

    return pagePermission;
  },
};
