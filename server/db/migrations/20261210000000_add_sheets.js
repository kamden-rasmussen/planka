/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sheets: shared typed tables. `yjs_state` is the persisted Yjs document (the source of truth for
// the content), `data` the JSON snapshot of it. There are no foreign keys: cascades are done in
// the application code, as for pages.

module.exports.up = async (knex) => {
  await knex.schema.createTable('sheet', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('project_id').notNullable();
    table.bigInteger('board_id');
    table.bigInteger('owner_user_id');
    table.bigInteger('created_by_id');
    table.bigInteger('updated_by_id');

    table.specificType('position', 'double precision').notNullable();
    table.text('name').notNullable();
    table.binary('yjs_state');
    table.jsonb('data');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.index('project_id');
    table.index('board_id');
    table.index('owner_user_id');
    table.index('position');
  });

  await knex.schema.createTable('sheet_permission', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('sheet_id').notNullable();
    table.bigInteger('user_id').notNullable();

    table.boolean('can_read').notNullable().defaultTo(false);
    table.boolean('can_write').notNullable().defaultTo(false);
    table.boolean('can_delete').notNullable().defaultTo(false);
    table.boolean('is_admin').notNullable().defaultTo(false);

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['sheet_id', 'user_id']);
    table.index('user_id');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('sheet_permission');
  await knex.schema.dropTable('sheet');
};
