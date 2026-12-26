/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// `values.parent` is the new parent page, `null` to make the page a root page, or undefined to
// keep the current parent. `values.ownerUserId` transfers the ownership. Validation (same
// project, not a descendant, rights) is done by the caller.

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
    const { parent, ...values } = inputs.values;

    const isParentChanged =
      !_.isUndefined(parent) && (parent ? parent.id : null) !== (record.parentId || null);

    const isOwnerChanged =
      !_.isUndefined(values.ownerUserId) && values.ownerUserId !== record.ownerUserId;

    // Filing under another board changes who can read the page and its subtree, when board
    // members can read pages
    const isBoardChanged =
      !_.isUndefined(values.boardId) && (values.boardId || null) !== (record.boardId || null);

    const isBoardWriteChanged =
      !_.isUndefined(values.boardMembersCanWrite) &&
      values.boardMembersCanWrite !== record.boardMembersCanWrite;

    // Moves, ownership transfers and board access settings change who can read the page and its
    // subtree
    const isAccessChanged =
      isParentChanged || isOwnerChanged || isBoardChanged || isBoardWriteChanged;

    const parentId = isParentChanged ? (parent && parent.id) || null : record.parentId || null;

    if (isParentChanged || !_.isUndefined(values.position)) {
      values.position = await sails.helpers.pages.insertAmongSiblings.with({
        parentId,
        projectId: record.projectId,
        position: values.position,
        exceptId: record.id,
      });
    }

    if (isParentChanged) {
      values.parentId = parentId;
    }

    const prevSnapshot = isAccessChanged
      ? await sails.helpers.pages.getAccessSnapshot(record.projectId)
      : null;

    const page = await Page.qm.updateOne(record.id, {
      ...values,
      updatedById: inputs.actorUser.id,
    });

    if (page) {
      const snapshot = await sails.helpers.pages.getAccessSnapshot(record.projectId);

      let readerUserIds = snapshot.readerUserIdsByPageId[page.id];

      if (prevSnapshot) {
        // Users who gain or lose access get the page created or deleted instead
        const prevReaderUserIds = prevSnapshot.readerUserIdsByPageId[page.id] || new Set();
        readerUserIds = [...readerUserIds].filter((userId) => prevReaderUserIds.has(userId));
      }

      await sails.helpers.pages.broadcastToReaders.with({
        readerUserIdsByPageId: {
          [page.id]: readerUserIds,
        },
        messages: [
          {
            pageId: page.id,
            event: 'pageUpdate',
            data: {
              item: page,
            },
          },
        ],
        request: inputs.request,
      });

      if (prevSnapshot) {
        await sails.helpers.pages.broadcastAccessChanges.with({
          before: prevSnapshot,
          after: snapshot,
        });
      }

      const webhooks = await Webhook.qm.getAll();

      sails.helpers.utils.sendWebhooks.with({
        webhooks,
        event: Webhook.Events.PAGE_UPDATE,
        buildData: () => ({
          item: page,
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

    return page;
  },
};
