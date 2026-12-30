/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Copies a sheet (columns, and rows when `includeRows`) with its tabs right after the original,
// unless a position is given. A tab is copied as another tab of the same sheet. The duplicator
// owns the copy, and the permissions are not copied.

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
      // A tab goes among the tabs of its sheet
      const siblings = record.isTab
        ? await Sheet.qm.getByParentIds([record.parentId])
        : (await Sheet.qm.getByProjectId(record.projectId)).filter((sibling) => !sibling.isTab);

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

    const copyContent = async (source, target) => {
      const data = await Sheet.qm.getDataById(source.id);

      if (data) {
        await Sheet.qm.setDataById(target.id, includeRows ? data : sheetData.withoutRows(data));
        await Sheet.qm.setYjsStateById(target.id, sheetData.buildState(data, { includeRows }));
      }

      if (includeRows) {
        // The live document may be ahead of the snapshot
        await sails.helpers.sheetCollab.copyState(source.id, target.id);
      }
    };

    const sheet = await Sheet.qm.createOne({
      position,
      boardId: record.isTab ? null : record.boardId || null,
      parentId: record.isTab ? record.parentId : null,
      isTab: record.isTab,
      tabName: record.tabName,
      tabPosition: record.tabPosition,
      projectId: record.projectId,
      name: _.isUndefined(values.name) ? `${record.name} (copy)` : values.name,
      ownerUserId: inputs.actorUser.id,
      createdById: inputs.actorUser.id,
      updatedById: inputs.actorUser.id,
    });

    await copyContent(record, sheet);

    // The tabs of a sheet are copied with it
    const tabs = record.isTab ? [] : await Sheet.qm.getByParentIds([record.id]);
    const tabCopies = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const tab of tabs) {
      // eslint-disable-next-line no-await-in-loop
      const tabCopy = await Sheet.qm.createOne({
        position: tab.position,
        parentId: sheet.id,
        isTab: true,
        projectId: record.projectId,
        name: tab.name,
        ownerUserId: inputs.actorUser.id,
        createdById: inputs.actorUser.id,
        updatedById: inputs.actorUser.id,
      });

      // eslint-disable-next-line no-await-in-loop
      await copyContent(tab, tabCopy);
      tabCopies.push(tabCopy);
    }

    const { readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(
      record.projectId,
    );

    await sails.helpers.sheets.broadcastToReaders.with({
      readerUserIdsBySheetId,
      messages: [sheet, ...tabCopies].map((createdSheet) => ({
        sheetId: createdSheet.id,
        event: 'sheetCreate',
        data: {
          item: createdSheet,
        },
      })),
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
