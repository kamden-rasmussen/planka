/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sends a comment event to the users who can read the page of the comment.

module.exports = {
  inputs: {
    page: {
      type: 'ref',
      required: true,
    },
    event: {
      type: 'string',
      required: true,
    },
    data: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const snapshot = await sails.helpers.pages.getAccessSnapshot(inputs.page.projectId);

    await sails.helpers.pages.broadcastToReaders.with({
      readerUserIdsByPageId: {
        [inputs.page.id]: snapshot.readerUserIdsByPageId[inputs.page.id],
      },
      messages: [
        {
          pageId: inputs.page.id,
          event: inputs.event,
          data: inputs.data,
        },
      ],
      request: inputs.request,
    });
  },
};
