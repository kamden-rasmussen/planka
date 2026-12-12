/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Tabs: a page or a sheet can hold several tabs. The item itself is the first tab (labelled by
// `tab_name`), the other tabs are rows of the same table with `is_tab` set and `parent_id` the
// item they belong to (labelled by `name`), so permissions, co-editing and cascades follow it.

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.boolean('is_tab').notNullable().defaultTo(false);
    table.text('tab_name');
  });

  await knex.schema.alterTable('sheet', (table) => {
    /* Columns */

    table.bigInteger('parent_id');
    table.boolean('is_tab').notNullable().defaultTo(false);
    table.text('tab_name');

    /* Indexes */

    table.index('parent_id');
  });

  await knex.raw(
    'ALTER TABLE sheet ADD CONSTRAINT sheet_tab_parent_check CHECK (is_tab = (parent_id IS NOT NULL))',
  );
};

module.exports.down = async (knex) => {
  await knex.raw('ALTER TABLE sheet DROP CONSTRAINT sheet_tab_parent_check');

  await knex.schema.alterTable('sheet', (table) => {
    table.dropColumn('tab_name');
    table.dropColumn('is_tab');
    table.dropColumn('parent_id');
  });

  await knex.schema.alterTable('page', (table) => {
    table.dropColumn('tab_name');
    table.dropColumn('is_tab');
  });
};
