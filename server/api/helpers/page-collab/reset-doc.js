/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The page's markdown content was replaced outside of co-editing (REST API): drops its Yjs
// document (in memory and `yjs_state`) and tells the connected clients (`pageDocReset`) to rejoin,
// so that the document is rebuilt from the new content.

const pageCollab = require('../../../utils/page-collab');

module.exports = {
  inputs: {
    id: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    await pageCollab.reset(inputs.id);
  },
};
