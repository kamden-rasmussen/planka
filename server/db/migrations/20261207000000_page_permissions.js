/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Replaces the root-page memberships (editor/viewer) with per-page permission grants and adds
// page ownership. Editors become read/write/delete grants, viewers read grants. A membership of
// the page owner is not migrated: the owner already has every right.

module.exports.up = async (knex) => {
  await knex.schema.alterTable('page', (table) => {
    /* Columns */

    table.bigInteger('owner_user_id');

    /* Indexes */

    table.index('owner_user_id');
  });

  await knex.raw('UPDATE page SET owner_user_id = created_by_id');

  await knex.schema.createTable('page_permission', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('page_id').notNullable();
    table.bigInteger('user_id').notNullable();

    table.boolean('can_read').notNullable().defaultTo(false);
    table.boolean('can_write').notNullable().defaultTo(false);
    table.boolean('can_delete').notNullable().defaultTo(false);
    table.boolean('is_admin').notNullable().defaultTo(false);

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['page_id', 'user_id']);
    table.index('user_id');
  });

  await knex.raw(`
    INSERT INTO page_permission (page_id, user_id, can_read, can_write, can_delete, is_admin, created_at, updated_at)
    SELECT page_membership.page_id, page_membership.user_id, TRUE, page_membership.role = 'editor', page_membership.role = 'editor', FALSE, page_membership.created_at, page_membership.updated_at
    FROM page_membership
    JOIN page ON page.id = page_membership.page_id
    WHERE page.owner_user_id IS DISTINCT FROM page_membership.user_id
  `);

  await knex.schema.dropTable('page_membership');
};

// Lossy: memberships only exist on root pages, so grants on sub-pages are dropped. Grants with
// write, delete or admin rights become editor memberships, read grants viewer memberships, and
// the owner of a root page becomes its editor member.
module.exports.down = async (knex) => {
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

  await knex.raw(`
    INSERT INTO page_membership (page_id, user_id, role, created_at, updated_at)
    SELECT page_permission.page_id, page_permission.user_id, CASE WHEN page_permission.can_write OR page_permission.can_delete OR page_permission.is_admin THEN 'editor' ELSE 'viewer' END, page_permission.created_at, page_permission.updated_at
    FROM page_permission
    JOIN page ON page.id = page_permission.page_id
    WHERE page.parent_id IS NULL AND (page_permission.can_read OR page_permission.can_write OR page_permission.can_delete OR page_permission.is_admin)
  `);

  await knex.raw(`
    INSERT INTO page_membership (page_id, user_id, role, created_at, updated_at)
    SELECT id, owner_user_id, 'editor', created_at, updated_at
    FROM page
    WHERE parent_id IS NULL AND owner_user_id IS NOT NULL
    ON CONFLICT (page_id, user_id) DO UPDATE SET role = 'editor'
  `);

  await knex.schema.dropTable('page_permission');

  await knex.schema.alterTable('page', (table) => {
    table.dropColumn('owner_user_id');
  });
};
