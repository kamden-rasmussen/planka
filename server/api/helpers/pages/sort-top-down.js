/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sorts pages so that every page comes after its parent (when the parent is in the list).
// Pages of the same depth keep their original order. Reverse the result for bottom-up order.

module.exports = {
  sync: true,

  inputs: {
    records: {
      type: 'ref',
      required: true,
    },
  },

  fn(inputs) {
    const pageById = _.keyBy(inputs.records, 'id');
    const depthById = {};

    const getDepth = (page) => {
      if (_.isUndefined(depthById[page.id])) {
        const parent = page.parentId && pageById[page.parentId];
        depthById[page.id] = 0; // guards against cycles
        depthById[page.id] = parent ? getDepth(parent) + 1 : 0;
      }

      return depthById[page.id];
    };

    return _.sortBy(inputs.records, (page) => getDepth(page));
  },
};
