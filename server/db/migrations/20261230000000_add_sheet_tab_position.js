/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Where a sheet's own tab sits among its tabs, in the same numbering as their positions. Null (the
// existing sheets) keeps it first.

exports.up = (knex) =>
  knex.schema.alterTable('sheet', (table) => {
    /* Columns */

    table.double('tab_position');
  });

exports.down = (knex) =>
  knex.schema.alterTable('sheet', (table) => {
    table.dropColumn('tab_position');
  });
