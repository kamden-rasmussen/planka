/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Resolves the final position of a page among its siblings (the pages with the same parent, or
// the root pages of the project when `parentId` is null), repositioning siblings if needed.
// When `position` is omitted, the page goes after the last sibling.

const POSITION_GAP = 65536;

module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      required: true,
    },
    parentId: {
      type: 'ref', // null for root pages
    },
    position: {
      type: 'number',
    },
    exceptId: {
      type: 'string',
    },
  },

  async fn(inputs) {
    const parentId = inputs.parentId || null;

    const siblings = await Page.qm.getByProjectIdAndParentId(inputs.projectId, parentId, {
      exceptIdOrIds: inputs.exceptId,
    });

    let { position: requestedPosition } = inputs;

    if (_.isUndefined(requestedPosition)) {
      requestedPosition =
        siblings.length > 0 ? _.last(siblings).position + POSITION_GAP : POSITION_GAP;
    }

    const { position, repositions } = sails.helpers.utils.insertToPositionables(
      requestedPosition,
      siblings,
    );

    if (repositions.length > 0) {
      const messages = [];

      // eslint-disable-next-line no-restricted-syntax
      for (const reposition of repositions) {
        // eslint-disable-next-line no-await-in-loop
        await Page.qm.updateOne(
          {
            id: reposition.record.id,
            projectId: reposition.record.projectId,
          },
          {
            position: reposition.position,
          },
        );

        messages.push({
          pageId: reposition.record.id,
          event: 'pageUpdate',
          data: {
            item: {
              id: reposition.record.id,
              position: reposition.position,
            },
          },
        });

        // TODO: send webhooks
      }

      const { readerUserIdsByPageId } = await sails.helpers.pages.getAccessSnapshot(
        inputs.projectId,
      );

      await sails.helpers.pages.broadcastToReaders.with({
        messages,
        readerUserIdsByPageId,
      });
    }

    return position;
  },
};
