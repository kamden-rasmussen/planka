/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Deep copies a page with all of its descendants. The copy is placed as a sibling right after
// the original, unless a position is given.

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
    rootPage: {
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
      rootPage: parentId ? inputs.rootPage : undefined,
    });

    const { page, pageMembership } = await Page.qm.createOne(
      {
        position,
        parentId,
        projectId: record.projectId,
        name: _.isUndefined(values.name) ? `${record.name} (copy)` : values.name,
        content: record.content,
        createdById: inputs.actorUser.id,
        updatedById: inputs.actorUser.id,
      },
      {
        // The creator of a root page becomes its editor member
        user: parentId ? undefined : inputs.actorUser,
      },
    );

    await sails.helpers.pageCollab.copyState(record.id, page.id);

    const descendants = await Page.qm.getDescendantsByIds(record.id);
    const newIdById = {
      [record.id]: page.id,
    };

    const pages = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const descendant of sails.helpers.pages.sortTopDown(descendants)) {
      // eslint-disable-next-line no-await-in-loop
      const { page: descendantCopy } = await Page.qm.createOne({
        projectId: descendant.projectId,
        parentId: newIdById[descendant.parentId],
        position: descendant.position,
        name: descendant.name,
        content: descendant.content,
        createdById: inputs.actorUser.id,
        updatedById: inputs.actorUser.id,
      });

      newIdById[descendant.id] = descendantCopy.id;
      pages.push(descendantCopy);

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.pageCollab.copyState(descendant.id, descendantCopy.id);
    }

    const rootPage = parentId ? inputs.rootPage : page;
    const userIds = await sails.helpers.pages.getAccessorUserIds(rootPage);

    const messages = [
      {
        event: 'pageCreate',
        data: {
          item: page,
        },
      },
    ];

    if (pageMembership) {
      messages.push({
        event: 'pageMembershipCreate',
        data: {
          item: pageMembership,
        },
      });
    }

    pages.forEach((pageItem) => {
      messages.push({
        event: 'pageCreate',
        data: {
          item: pageItem,
        },
      });
    });

    await sails.helpers.pages.broadcast.with({
      userIds,
      messages,
      rootPageIds: [rootPage.id],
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
      pageMembership,
      pages,
    };
  },
};
