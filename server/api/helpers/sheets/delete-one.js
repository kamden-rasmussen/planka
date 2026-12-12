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
    // Collected before the sheet and its permissions are gone
    const { readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(
      inputs.record.projectId,
    );

    // The tabs of the sheet go with it
    const tabs = inputs.record.isTab ? [] : await Sheet.qm.getByParentIds([inputs.record.id]);

    await sails.helpers.sheets.deleteRelated([inputs.record, ...tabs]);

    const deletedTabs =
      tabs.length > 0 ? await Sheet.qm.delete({ id: sails.helpers.utils.mapRecords(tabs) }) : [];

    const sheet = await Sheet.qm.deleteOne(inputs.record.id);

    if (sheet) {
      await sails.helpers.sheets.broadcastToReaders.with({
        readerUserIdsBySheetId,
        messages: [...deletedTabs, sheet].map((deletedSheet) => ({
          sheetId: deletedSheet.id,
          event: 'sheetDelete',
          data: {
            item: deletedSheet,
          },
        })),
        request: inputs.request,
      });

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.SHEET_DELETE,
        buildData: () => ({
          item: sheet,
          included: {
            projects: [inputs.project],
          },
        }),
        user: inputs.actorUser,
      });
    }

    return sheet;
  },
};
