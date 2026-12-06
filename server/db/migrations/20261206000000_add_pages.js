/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports.up = async (knex) => {
  await knex.schema.createTable('page', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('project_id').notNullable();
    table.bigInteger('parent_id');
    table.bigInteger('created_by_id');
    table.bigInteger('updated_by_id');

    table.specificType('position', 'double precision').notNullable();
    table.text('name').notNullable();
    table.text('content');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.index('project_id');
    table.index('parent_id');
    table.index('position');
  });

  await knex.schema.createTable('page_membership', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('page_id').notNullable();
    table.bigInteger('user_id').notNullable();

    table.text('role').notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['page_id', 'user_id']);
    table.index('user_id');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('page_membership');
  await knex.schema.dropTable('page');
};
