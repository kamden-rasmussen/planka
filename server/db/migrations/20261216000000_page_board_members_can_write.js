/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Per root page: every member of the board it is filed under can edit it and its subtree. Off for
// the existing pages, which keep their access.

exports.up = (knex) =>
  knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.boolean('board_members_can_write').notNullable().defaultTo(false);
  });

exports.down = (knex) =>
  knex.schema.alterTable('page', (table) => {
    table.dropColumn('board_members_can_write');
  });
