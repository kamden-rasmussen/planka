/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Runs `run` (an async function making a change that can alter who can read pages through the
// instance setting `boardMembersCanReadPages`: a board membership or a filing board changes, or the
// setting itself) and fans out the access changes it caused in the given projects: `pageCreate`
// for users who gained read access, `pageDelete` for those who lost it (see
// broadcastAccessChanges). Does nothing more than `run` when the setting is off, unless `force`
// is set (the setting is being changed by `run`). Resolves to the result of `run`.

module.exports = {
  inputs: {
    projectIds: {
      type: 'ref',
      required: true,
    },
    run: {
      type: 'ref',
      required: true,
    },
    force: {
      type: 'boolean',
      defaultsTo: false,
    },
  },

  async fn(inputs) {
    const projectIds = _.uniq(inputs.projectIds);

    let isTracked = inputs.force;

    if (!isTracked) {
      const config = await Config.qm.getOneMain();
      isTracked = !!(config && config.boardMembersCanReadPages);
    }

    if (!isTracked || projectIds.length === 0) {
      return inputs.run();
    }

    const before = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const projectId of projectIds) {
      before.push({
        // eslint-disable-next-line no-await-in-loop
        pages: await sails.helpers.pages.getAccessSnapshot(projectId),
        // eslint-disable-next-line no-await-in-loop
        sheets: await sails.helpers.sheets.getAccessSnapshot(projectId),
      });
    }

    const result = await inputs.run();

    for (let i = 0; i < projectIds.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const after = await sails.helpers.pages.getAccessSnapshot(projectIds[i]);

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.pages.broadcastAccessChanges.with({
        before: before[i].pages,
        after,
      });

      // Sheets are filed under boards too
      // eslint-disable-next-line no-await-in-loop
      const sheetsAfter = await sails.helpers.sheets.getAccessSnapshot(projectIds[i]);

      // eslint-disable-next-line no-await-in-loop
      await sails.helpers.sheets.broadcastAccessChanges.with({
        before: before[i].sheets,
        after: sheetsAfter,
      });
    }

    return result;
  },
};
