/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Per sheet: every member of the board it is filed under can edit it and its tabs. Off for the
// existing sheets, which keep their access.

exports.up = (knex) =>
  knex.schema.alterTable('sheet', (table) => {
    /* Columns */

    table.boolean('board_members_can_write').notNullable().defaultTo(false);
  });

exports.down = (knex) =>
  knex.schema.alterTable('sheet', (table) => {
    table.dropColumn('board_members_can_write');
  });
