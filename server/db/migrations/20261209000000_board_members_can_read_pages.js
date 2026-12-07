/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Instance setting: members of a board can read the pages filed under that board.

exports.up = (knex) =>
  knex.schema.alterTable('config', (table) => {
    /* Columns */

    table.boolean('board_members_can_read_pages').notNullable().defaultTo(false);
  });

exports.down = (knex) =>
  knex.schema.alterTable('config', (table) => {
    table.dropColumn('board_members_can_read_pages');
  });
