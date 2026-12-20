/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Comment permission on pages and anchored comments / suggested changes. A reply has a parent_id
// and no anchor. There are no foreign keys: deleting a page deletes its comments in the
// application code.

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page_permission', (table) => {
    /* Columns */

    table.boolean('can_comment').notNullable().defaultTo(false);
  });

  // Everybody who could write could already (implicitly) comment
  await knex('page_permission').where('can_write', true).update({ can_comment: true });

  await knex.schema.createTable('page_comment', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('page_id').notNullable();
    table.bigInteger('parent_id');
    table.bigInteger('user_id');

    table.text('body').notNullable();
    table.text('quoted_text');
    table.text('suggested_text');
    table.jsonb('anchor');
    table.text('status').notNullable().defaultTo('open');
    table.bigInteger('resolved_by_id');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.index('page_id');
    table.index('parent_id');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('page_comment');

  await knex.schema.alterTable('page_permission', (table) => {
    table.dropColumn('can_comment');
  });
};
