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
    sheet: {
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

    const prevSnapshot = await sails.helpers.sheets.getAccessSnapshot(inputs.sheet.projectId);

    const values = _.pick(
      SheetPermission.normalizeValues({
        ..._.pick(record, ['canRead', 'canWrite', 'canDelete', 'isAdmin']),
        ...inputs.values,
      }),
      ['canRead', 'canWrite', 'canDelete', 'isAdmin'],
    );

    const sheetPermission = await SheetPermission.qm.updateOne(record.id, values);

    if (sheetPermission) {
      const snapshot = await sails.helpers.sheets.getAccessSnapshot(inputs.sheet.projectId);

      const prevReaderUserIds = prevSnapshot.readerUserIdsBySheetId[inputs.sheet.id];
      const readerUserIds = [...snapshot.readerUserIdsBySheetId[inputs.sheet.id]].filter((userId) =>
        prevReaderUserIds.has(userId),
      );

      await sails.helpers.sheets.broadcastToReaders.with({
        readerUserIdsBySheetId: {
          [inputs.sheet.id]: readerUserIds,
        },
        messages: [
          {
            sheetId: inputs.sheet.id,
            event: 'sheetPermissionUpdate',
            data: {
              item: sheetPermission,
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
        event: Webhook.Events.SHEET_PERMISSION_UPDATE,
        buildData: () => ({
          item: sheetPermission,
          included: {
            projects: [inputs.project],
            sheets: [inputs.sheet],
          },
        }),
        buildPrevData: () => ({
          item: record,
        }),
        user: inputs.actorUser,
      });
    }

    return sheetPermission;
  },
};
