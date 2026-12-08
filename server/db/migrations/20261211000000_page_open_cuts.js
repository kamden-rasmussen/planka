/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Keys of the open toggles ({% cut %}) of a page, shared by everyone viewing the page
// (presenter mode follows them).

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.jsonb('open_cuts').notNullable().defaultTo('[]');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    table.dropColumn('open_cuts');
  });
};
