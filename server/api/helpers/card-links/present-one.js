/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The card link with a summary of its target: its name and, for a sub-page, the names of its
// ancestors (root first). Only for users who can read the target (see presentMany).

module.exports = {
  sync: true,

  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    access: {
      type: 'ref',
      required: true,
    },
  },

  fn(inputs) {
    const { record, access } = inputs;

    if (record.sheetId) {
      return {
        ...record,
        target: {
          name: access.sheetById[record.sheetId].name,
          path: [],
        },
      };
    }

    const page = access.pageById[record.pageId];

    const path = [];
    for (
      let parent = access.pageById[page.parentId];
      parent;
      parent = access.pageById[parent.parentId]
    ) {
      path.unshift(parent.name);
    }

    return {
      ...record,
      target: {
        name: page.name,
        path,
      },
    };
  },
};
