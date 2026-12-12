/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pages and sheets linked to a card (same project). Exactly one of page_id and sheet_id is set.
// There are no foreign keys: deleting a card, page or sheet deletes its links in the application
// code.

module.exports.up = async (knex) => {
  await knex.schema.createTable('card_link', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('card_id').notNullable();
    table.bigInteger('page_id');
    table.bigInteger('sheet_id');
    table.bigInteger('created_by_id');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['card_id', 'page_id']);
    table.unique(['card_id', 'sheet_id']);
    table.index('page_id');
    table.index('sheet_id');
  });

  await knex.raw(
    'ALTER TABLE card_link ADD CONSTRAINT card_link_target_check CHECK ((page_id IS NULL) <> (sheet_id IS NULL))',
  );
};

module.exports.down = (knex) => knex.schema.dropTable('card_link');
