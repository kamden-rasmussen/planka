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
    const prevSnapshot = await sails.helpers.sheets.getAccessSnapshot(inputs.sheet.projectId);

    const sheetPermission = await SheetPermission.qm.deleteOne(inputs.record.id);

    if (sheetPermission) {
      // Sent to the users who could read the sheet, so the removed user is notified too
      await sails.helpers.sheets.broadcastToReaders.with({
        readerUserIdsBySheetId: prevSnapshot.readerUserIdsBySheetId,
        messages: [
          {
            sheetId: inputs.sheet.id,
            event: 'sheetPermissionDelete',
            data: {
              item: sheetPermission,
            },
          },
        ],
        request: inputs.request,
      });

      const snapshot = await sails.helpers.sheets.getAccessSnapshot(inputs.sheet.projectId);

      await sails.helpers.sheets.broadcastAccessChanges.with({
        before: prevSnapshot,
        after: snapshot,
      });

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.SHEET_PERMISSION_DELETE,
        buildData: () => ({
          item: sheetPermission,
          included: {
            projects: [inputs.project],
            sheets: [inputs.sheet],
          },
        }),
        user: inputs.actorUser,
      });
    }

    return sheetPermission;
  },
};
