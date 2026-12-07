/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The creator becomes the owner of the sheet. `values.template` (a readable sheet) makes the new
// sheet start from its columns, and from its rows too when `values.includeRows` is set.

const sheetCollab = require('../../../utils/sheet-collab');
const sheetData = require('../../../utils/sheet-data');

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
    const { template, includeRows, ...values } = inputs.values;

    const sheet = await Sheet.qm.createOne({
      ...values,
      projectId: inputs.project.id,
      ownerUserId: inputs.actorUser.id,
      createdById: inputs.actorUser.id,
      updatedById: inputs.actorUser.id,
    });

    if (template) {
      const templateData = await Sheet.qm.getDataById(template.id);

      if (templateData) {
        const data = includeRows ? templateData : sheetData.withoutRows(templateData);

        await Sheet.qm.setDataById(sheet.id, data);
        await Sheet.qm.setYjsStateById(
          sheet.id,
          sheetData.buildState(templateData, { includeRows: !!includeRows }),
        );
      }

      if (includeRows) {
        // The live document of the template may be ahead of its snapshot. An empty one (e.g. after
        // a data reset) must not replace the state built above.
        const templateState = await sheetCollab.getState(template.id);

        if (templateState && sheetData.hasStateContent(templateState)) {
          await sails.helpers.sheetCollab.copyState(template.id, sheet.id);
        }
      }
    }

    const { readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(
      inputs.project.id,
    );

    await sails.helpers.sheets.broadcastToReaders.with({
      readerUserIdsBySheetId,
      messages: [
        {
          sheetId: sheet.id,
          event: 'sheetCreate',
          data: {
            item: sheet,
          },
        },
      ],
      request: inputs.request,
    });

    const webhooks = await Webhook.qm.getAll();

    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.SHEET_CREATE,
      buildData: () => ({
        item: sheet,
        included: {
          projects: [inputs.project],
        },
      }),
      user: inputs.actorUser,
    });

    return sheet;
  },
};
