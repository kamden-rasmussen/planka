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
    userAlreadyHasSheetPermission: {},
  },

  async fn(inputs) {
    const { values } = inputs;

    const prevSnapshot = await sails.helpers.sheets.getAccessSnapshot(values.sheet.projectId);

    let sheetPermission;
    try {
      sheetPermission = await SheetPermission.qm.createOne(
        SheetPermission.normalizeValues({
          ..._.pick(values, ['canRead', 'canWrite', 'canDelete', 'isAdmin']),
          sheetId: values.sheet.id,
          userId: values.user.id,
        }),
      );
    } catch (error) {
      if (error.code === 'E_UNIQUE') {
        throw 'userAlreadyHasSheetPermission';
      }

      throw error;
    }

    const snapshot = await sails.helpers.sheets.getAccessSnapshot(values.sheet.projectId);

    // Users who just gained access get the permission along with the sheets
    await sails.helpers.sheets.broadcastToReaders.with({
      readerUserIdsBySheetId: prevSnapshot.readerUserIdsBySheetId,
      messages: [
        {
          sheetId: values.sheet.id,
          event: 'sheetPermissionCreate',
          data: {
            item: sheetPermission,
            included: {
              users: [sails.helpers.users.presentOne(values.user, {})],
            },
          },
        },
      ],
      request: inputs.request,
    });

    await sails.helpers.sheets.broadcastAccessChanges.with({
      before: prevSnapshot,
      after: snapshot,
    });

    const webhooks = await Webhook.qm.getAll();

    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.SHEET_PERMISSION_CREATE,
      buildData: () => ({
        item: sheetPermission,
        included: {
          projects: [inputs.project],
          sheets: [values.sheet],
          users: [sails.helpers.users.presentOne(values.user)],
        },
      }),
      user: inputs.actorUser,
    });

    return sheetPermission;
  },
};
