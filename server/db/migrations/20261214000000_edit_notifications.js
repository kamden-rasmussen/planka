/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Edit notifications of pages and sheets. `item_subscription` holds a user's switch for an item
// (no row: only the owner is subscribed); an editor gets an enabled row on their first edit.
// `edit_session` holds the open editing session of a user on an item, one notification is sent
// per session once it has been idle long enough. Notifications can now be about a page or a sheet
// instead of a card. Tabs are counted as their item. The idle time that ends a session is an
// instance setting (15, 30, 45 or 60 minutes).

module.exports.up = async (knex) => {
  await knex.schema.alterTable('config', (table) => {
    /* Columns */

    table.integer('edit_notification_idle_minutes').notNullable().defaultTo(15);
  });

  await knex.schema.createTable('item_subscription', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.text('item_type').notNullable();
    table.bigInteger('item_id').notNullable();
    table.bigInteger('user_id').notNullable();

    table.boolean('is_enabled').notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['item_type', 'item_id', 'user_id']);
    table.index('user_id');
  });

  await knex.schema.createTable('edit_session', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.text('item_type').notNullable();
    table.bigInteger('item_id').notNullable();
    table.bigInteger('user_id').notNullable();

    table.timestamp('started_at', true).notNullable();
    table.timestamp('last_edited_at', true).notNullable();

    /* Indexes */

    table.unique(['item_type', 'item_id', 'user_id']);
    table.index('last_edited_at');
  });

  // The last editors of existing items (other than their owners) count as past editors
  await knex.raw(`
    INSERT INTO item_subscription (item_type, item_id, user_id, is_enabled, created_at)
    SELECT DISTINCT 'page', COALESCE(CASE WHEN page.is_tab THEN page.parent_id END, page.id), page.updated_by_id, TRUE, NOW()
    FROM page
    WHERE page.updated_by_id IS NOT NULL
    ON CONFLICT DO NOTHING
  `);

  await knex.raw(`
    INSERT INTO item_subscription (item_type, item_id, user_id, is_enabled, created_at)
    SELECT DISTINCT 'sheet', COALESCE(CASE WHEN sheet.is_tab THEN sheet.parent_id END, sheet.id), sheet.updated_by_id, TRUE, NOW()
    FROM sheet
    WHERE sheet.updated_by_id IS NOT NULL
    ON CONFLICT DO NOTHING
  `);

  await knex.schema.alterTable('notification', (table) => {
    /* Columns */

    table.bigInteger('page_id');
    table.bigInteger('sheet_id');

    /* Modifications */

    table.setNullable('board_id');
    table.setNullable('card_id');

    /* Indexes */

    table.index('page_id');
    table.index('sheet_id');
  });
};

module.exports.down = async (knex) => {
  await knex('notification').whereNull('card_id').delete();

  await knex.schema.alterTable('notification', (table) => {
    table.dropColumn('page_id');
    table.dropColumn('sheet_id');

    table.dropNullable('board_id');
    table.dropNullable('card_id');
  });

  await knex.schema.dropTable('edit_session');
  await knex.schema.dropTable('item_subscription');

  await knex.schema.alterTable('config', (table) => {
    table.dropColumn('edit_notification_idle_minutes');
  });
};
