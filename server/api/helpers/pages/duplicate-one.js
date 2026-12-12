/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Deep copies a page with all of its descendants. The copy is placed as a sibling right after
// the original, unless a position is given. The duplicator owns every copied page, and the
// permissions are not copied.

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
    const parentId = record.parentId || null;

    let { position: requestedPosition } = values;

    if (_.isUndefined(requestedPosition)) {
      const siblings = await Page.qm.getByProjectIdAndParentId(record.projectId, parentId);
      const nextSibling = siblings.find(
        (sibling) =>
          sibling.id !== record.id &&
          (sibling.position > record.position ||
            (sibling.position === record.position && sibling.id > record.id)),
      );

      requestedPosition = nextSibling
        ? record.position + (nextSibling.position - record.position) / 2
        : record.position + POSITION_GAP;
    }

    const position = await sails.helpers.pages.insertAmongSiblings.with({
      parentId,
      projectId: record.projectId,
      position: requestedPosition,
    });

    const page = await Page.qm.createOne({
      position,
      parentId,
      boardId: parentId ? null : record.boardId || null,
      projectId: record.projectId,
      name: _.isUndefined(values.name) ? `${record.name} (copy)` : values.name,
      content: record.content,
      isTab: record.isTab,
      tabName: record.tabName,
      ownerUserId: inputs.actorUser.id,
      createdById: inputs.actorUser.id,
      updatedById: inputs.actorUser.id,
    });

    await sails.helpers.pageCollab.copyState(record.id, page.id);

    const descendants = await Page.qm.getDescendantsByIds(record.id);
    const newIdById = {
      [record.id]: page.id,
    };

    const pages = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const descendant of sails.helpers.pages.sortTopDown(descendants)) {
      // eslint-disable-next-line no-await-in-loop
      const descendantCopy = await Page.qm.createOne({
        projectId: descendant.projectId,
        parentId: newIdById[descendant.parentId],
        position: descendant.position,
        name: descendant.name,
        content: descendant.content,
        isTab: descendant.isTab,
        tabName: descendant.tabName,
        ownerUserId: inputs.actorUser.id,
        createdById: inputs.actorUser.id,
        updatedById: inputs.actorUser.id,
      });

      newIdById[descendant.id] = descendantCopy.id;
      pages.push(descendantCopy);

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.pageCollab.copyState(descendant.id, descendantCopy.id);
    }

    const { readerUserIdsByPageId } = await sails.helpers.pages.getAccessSnapshot(record.projectId);

    await sails.helpers.pages.broadcastToReaders.with({
      readerUserIdsByPageId,
      messages: [page, ...pages].map((pageItem) => ({
        pageId: pageItem.id,
        event: 'pageCreate',
        data: {
          item: pageItem,
        },
      })),
      request: inputs.request,
    });

    const webhooks = await Webhook.qm.getAll();

    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.PAGE_CREATE,
      buildData: () => ({
        item: page,
        included: {
          projects: [inputs.project],
          pages,
        },
      }),
      user: inputs.actorUser,
    });

    return {
      page,
      pages,
    };
  },
};
