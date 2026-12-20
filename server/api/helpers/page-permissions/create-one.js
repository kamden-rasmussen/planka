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
    userAlreadyHasPagePermission: {},
  },

  async fn(inputs) {
    const { values } = inputs;

    const prevSnapshot = await sails.helpers.pages.getAccessSnapshot(values.page.projectId);

    let pagePermission;
    try {
      pagePermission = await PagePermission.qm.createOne(
        PagePermission.normalizeValues({
          ..._.pick(values, ['canRead', 'canComment', 'canWrite', 'canDelete', 'isAdmin']),
          pageId: values.page.id,
          userId: values.user.id,
        }),
      );
    } catch (error) {
      if (error.code === 'E_UNIQUE') {
        throw 'userAlreadyHasPagePermission';
      }

      throw error;
    }

    const snapshot = await sails.helpers.pages.getAccessSnapshot(values.page.projectId);

    // Users who just gained access get the permission along with the pages
    await sails.helpers.pages.broadcastToReaders.with({
      readerUserIdsByPageId: prevSnapshot.readerUserIdsByPageId,
      messages: [
        {
          pageId: values.page.id,
          event: 'pagePermissionCreate',
          data: {
            item: pagePermission,
            included: {
              users: [sails.helpers.users.presentOne(values.user, {})],
            },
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
      event: Webhook.Events.PAGE_PERMISSION_CREATE,
      buildData: () => ({
        item: pagePermission,
        included: {
          projects: [inputs.project],
          pages: [values.page],
          users: [sails.helpers.users.presentOne(values.user)],
        },
      }),
      user: inputs.actorUser,
    });

    return pagePermission;
  },
};
