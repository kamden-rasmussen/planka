/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The card links the user can read the target of, each with a summary of its target: its name
// and, for a sub-page, the names of its ancestors (root first).

module.exports = {
  sync: true,

  inputs: {
    records: {
      type: 'ref',
      required: true,
    },
    access: {
      type: 'ref',
      required: true,
    },
    userId: {
      type: 'string',
      required: true,
    },
  },

  fn(inputs) {
    const { access } = inputs;

    return inputs.records
      .filter((record) =>
        sails.helpers.cardLinks.getReaderUserIds(record, access).has(inputs.userId),
      )
      .map((record) => sails.helpers.cardLinks.presentOne(record, access));
  },
};
