/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Root pages can be filed under a board of their project. There is no foreign key: deleting a
// board clears the column in the application code (the pages are kept).

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.bigInteger('board_id');

    /* Indexes */

    table.index('board_id');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    table.dropIndex('board_id');
    table.dropColumn('board_id');
  });
};
