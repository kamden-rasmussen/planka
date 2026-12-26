/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// `values.ownerUserId` transfers the ownership, `values.boardId` files the sheet under another
// board. `values.data` (the JSON snapshot) is stored apart, and is not sent in the events.
// Validation (rights, same project) is done by the caller.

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
    const { record } = inputs;
    const { data, ...values } = inputs.values;

    const isOwnerChanged =
      !_.isUndefined(values.ownerUserId) && values.ownerUserId !== record.ownerUserId;

    // Filing under another board changes who can read the sheet, when board members can read
    const isBoardChanged =
      !_.isUndefined(values.boardId) && (values.boardId || null) !== (record.boardId || null);

    const isBoardWriteChanged =
      !_.isUndefined(values.boardMembersCanWrite) &&
      values.boardMembersCanWrite !== record.boardMembersCanWrite;

    const isAccessChanged = isOwnerChanged || isBoardChanged || isBoardWriteChanged;

    const prevSnapshot = isAccessChanged
      ? await sails.helpers.sheets.getAccessSnapshot(record.projectId)
      : null;

    const sheet = await Sheet.qm.updateOne(record.id, {
      ...values,
      updatedById: inputs.actorUser.id,
    });

    if (sheet) {
      if (!_.isUndefined(data)) {
        await Sheet.qm.setDataById(sheet.id, data);
      }

      const snapshot = await sails.helpers.sheets.getAccessSnapshot(record.projectId);

      let readerUserIds = snapshot.readerUserIdsBySheetId[sheet.id];

      if (prevSnapshot) {
        // Users who gain or lose access get the sheet created or deleted instead
        const prevReaderUserIds = prevSnapshot.readerUserIdsBySheetId[sheet.id] || new Set();

        readerUserIds = [...readerUserIds].filter((userId) => prevReaderUserIds.has(userId));
      }

      await sails.helpers.sheets.broadcastToReaders.with({
        readerUserIdsBySheetId: {
          [sheet.id]: readerUserIds,
        },
        messages: [
          {
            sheetId: sheet.id,
            event: 'sheetUpdate',
            data: {
              item: sheet,
            },
          },
        ],
        request: inputs.request,
      });

      if (prevSnapshot) {
        await sails.helpers.sheets.broadcastAccessChanges.with({
          before: prevSnapshot,
          after: snapshot,
        });
      }

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.SHEET_UPDATE,
        buildData: () => ({
          item: sheet,
          included: {
            projects: [inputs.project],
          },
        }),
        buildPrevData: () => ({
          item: record,
        }),
        user: inputs.actorUser,
      });
    }

    return sheet;
  },
};
