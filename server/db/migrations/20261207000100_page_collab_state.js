/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Persisted Yjs document of a page (real-time co-editing). Null means the document has not been
// built yet: the first writer to join builds it from the markdown `content`.

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.binary('yjs_state');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    table.dropColumn('yjs_state');
  });
};
