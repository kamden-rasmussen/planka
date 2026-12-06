/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// `values.parent` is the new parent page, `null` to make the page a root page, or undefined to
// keep the current parent. Validation (same project, not a descendant, rights) is done by the
// caller.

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
    const { record } = inputs;
    const { parent, ...values } = inputs.values;

    const isParentChanged =
      !_.isUndefined(parent) && (parent ? parent.id : null) !== (record.parentId || null);

    const parentId = isParentChanged ? (parent && parent.id) || null : record.parentId || null;

    let nextRootPage = inputs.rootPage;
    if (isParentChanged) {
      if (parent) {
        nextRootPage =
          parent.id === inputs.rootPage.id
            ? inputs.rootPage
            : await sails.helpers.pages.getRoot(parent);
      } else {
        nextRootPage = null; // the page itself
      }
    }

    const isRootChanged =
      isParentChanged && (nextRootPage ? nextRootPage.id : record.id) !== inputs.rootPage.id;

    if (isParentChanged || !_.isUndefined(values.position)) {
      values.position = await sails.helpers.pages.insertAmongSiblings.with({
        parentId,
        projectId: record.projectId,
        position: values.position,
        exceptId: record.id,
        rootPage: nextRootPage || undefined,
      });
    }

    if (isParentChanged) {
      values.parentId = parentId;
    }

    const prevUserIds = await sails.helpers.pages.getAccessorUserIds(inputs.rootPage);

    let deletedPageMemberships = [];
    if (isParentChanged && !record.parentId) {
      // A root page that becomes a sub-page: its memberships no longer apply
      deletedPageMemberships = await PageMembership.qm.delete({
        pageId: record.id,
      });
    }

    const page = await Page.qm.updateOne(record.id, {
      ...values,
      updatedById: inputs.actorUser.id,
    });

    if (page) {
      if (deletedPageMemberships.length > 0) {
        await sails.helpers.pages.broadcast.with({
          userIds: prevUserIds,
          rootPageIds: [inputs.rootPage.id],
          messages: deletedPageMemberships.map((pageMembership) => ({
            event: 'pageMembershipDelete',
            data: {
              item: pageMembership,
            },
          })),
          request: inputs.request,
        });
      }

      if (isRootChanged) {
        const userIds = await sails.helpers.pages.getAccessorUserIds(nextRootPage || page);

        const descendants = await Page.qm.getDescendantsByIds(page.id);
        const subtree = [page, ...sails.helpers.pages.sortTopDown(descendants)];

        // Users who keep access see a move, users who lose access see the subtree deleted,
        // users who gain access see it created
        await sails.helpers.pages.broadcast.with({
          userIds: _.intersection(prevUserIds, userIds),
          messages: [
            {
              event: 'pageUpdate',
              data: {
                item: page,
              },
            },
          ],
          request: inputs.request,
        });

        await sails.helpers.pages.broadcast.with({
          userIds: _.difference(prevUserIds, userIds),
          messages: [...subtree].reverse().map((subtreePage) => ({
            event: 'pageDelete',
            data: {
              item: subtreePage,
            },
          })),
          request: inputs.request,
        });

        await sails.helpers.pages.broadcast.with({
          userIds: _.difference(userIds, prevUserIds),
          messages: subtree.map((subtreePage) => ({
            event: 'pageCreate',
            data: {
              item: subtreePage,
            },
          })),
          request: inputs.request,
        });
      } else {
        await sails.helpers.pages.broadcast.with({
          userIds: prevUserIds,
          rootPageIds: [inputs.rootPage.id],
          messages: [
            {
              event: 'pageUpdate',
              data: {
                item: page,
              },
            },
          ],
          request: inputs.request,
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
