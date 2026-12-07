/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Copies a sheet (columns, and rows when `includeRows`) right after the original, unless a
// position is given. The duplicator owns the copy, and the permissions are not copied.

const sheetData = require('../../../utils/sheet-data');

const POSITION_GAP = 65536;

module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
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
    const { record, values } = inputs;
    const includeRows = _.isUndefined(values.includeRows) ? true : !!values.includeRows;

    let { position } = values;

    if (_.isUndefined(position)) {
      const siblings = await Sheet.qm.getByProjectId(record.projectId);

      const nextSibling = siblings.find(
        (sibling) =>
          sibling.id !== record.id &&
          (sibling.position > record.position ||
            (sibling.position === record.position && sibling.id > record.id)),
      );

      position = nextSibling
        ? record.position + (nextSibling.position - record.position) / 2
        : record.position + POSITION_GAP;
    }

    const sheet = await Sheet.qm.createOne({
      position,
      boardId: record.boardId || null,
      projectId: record.projectId,
      name: _.isUndefined(values.name) ? `${record.name} (copy)` : values.name,
      ownerUserId: inputs.actorUser.id,
      createdById: inputs.actorUser.id,
      updatedById: inputs.actorUser.id,
    });

    const data = await Sheet.qm.getDataById(record.id);

    if (data) {
      await Sheet.qm.setDataById(sheet.id, includeRows ? data : sheetData.withoutRows(data));
      await Sheet.qm.setYjsStateById(sheet.id, sheetData.buildState(data, { includeRows }));
    }

    if (includeRows) {
      // The live document may be ahead of the snapshot
      await sails.helpers.sheetCollab.copyState(record.id, sheet.id);
    }

    const { readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(
      record.projectId,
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
