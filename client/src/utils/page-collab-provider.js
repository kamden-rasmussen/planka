/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import CollabProvider from './collab-provider';

// The generic collab provider bound to the `page` type (endpoint /pages/:id/collab, events
// pageDocUpdate, pageAwareness, pageDocReset).
export default class PageCollabProvider extends CollabProvider {
  constructor({ pageId, ...options }) {
    super({
      ...options,
      type: 'page',
      id: pageId,
    });
  }
}
