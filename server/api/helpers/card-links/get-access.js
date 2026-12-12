/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// What the card links of a project may show, at this moment: the pages and sheets of the project
// and, by page id and by sheet id, the Set of ids of the users who can read it. A link is only
// shown (and broadcast) to users who can read its target.

module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    const { pageById, readerUserIdsByPageId } = await sails.helpers.pages.getAccessSnapshot(
      inputs.projectId,
    );

    const { sheetById, readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(
      inputs.projectId,
    );

    return {
      pageById,
      sheetById,
      readerUserIdsByPageId,
      readerUserIdsBySheetId,
    };
  },
};
