const { expect } = require('chai');
const initKnex = require('knex');

const knexfile = require('../../../db/knexfile');
const migration = require('../../../db/migrations/20261207000000_page_permissions');

// Runs the migration down and up again inside a transaction that is rolled back, so the test
// database is left untouched.
describe('Page permissions (migration)', () => {
  let knex;

  before(() => {
    knex = initKnex({
      ...knexfile,
      connection: {
        ...knexfile.connection,
        connectionString: process.env.TEST_DATABASE_URL,
      },
    });
  });

  after(() => knex.destroy());

  const withRollback = async (callback) => {
    const trx = await knex.transaction();

    try {
      await callback(trx);
    } finally {
      await trx.rollback();
    }
  };

  const hasTable = (trx, tableName) => trx.schema.hasTable(tableName);

  it('turns v1 memberships into grants (up) and back (down)', () =>
    withRollback(async (trx) => {
      await migration.down(trx);

      expect(await hasTable(trx, 'page_membership')).to.equal(true);
      expect(await hasTable(trx, 'page_permission')).to.equal(false);

      const now = new Date();

      const [root] = await trx('page')
        .insert({
          project_id: '1001',
          position: 65536,
          name: 'V1 root',
          created_by_id: '2001',
          created_at: now,
        })
        .returning(['id']);

      const [child] = await trx('page')
        .insert({
          project_id: '1001',
          parent_id: root.id,
          position: 65536,
          name: 'V1 child',
          created_by_id: '2002',
          created_at: now,
        })
        .returning(['id']);

      await trx('page_membership').insert([
        { page_id: root.id, user_id: '2001', role: 'editor', created_at: now },
        { page_id: root.id, user_id: '2002', role: 'editor', created_at: now },
        { page_id: root.id, user_id: '2003', role: 'viewer', created_at: now },
      ]);

      await migration.up(trx);

      expect(await hasTable(trx, 'page_membership')).to.equal(false);

      const pages = await trx('page').whereIn('id', [root.id, child.id]).orderBy('id');
      expect(pages.map((page) => page.owner_user_id)).to.deep.equal(['2001', '2002']);

      const grants = await trx('page_permission')
        .where('page_id', root.id)
        .orderBy('user_id')
        .select('user_id', 'can_read', 'can_write', 'can_delete', 'is_admin');

      // The creator (now the owner) gets no grant
      expect(grants).to.deep.equal([
        {
          user_id: '2002',
          can_read: true,
          can_write: true,
          can_delete: true,
          is_admin: false,
        },
        {
          user_id: '2003',
          can_read: true,
          can_write: false,
          can_delete: false,
          is_admin: false,
        },
      ]);

      // Grants on sub-pages cannot be represented by v1 and are dropped by down
      await trx('page_permission').insert({
        page_id: child.id,
        user_id: '2003',
        can_read: true,
        can_write: true,
        created_at: now,
      });

      await migration.down(trx);

      expect(await hasTable(trx, 'page_permission')).to.equal(false);
      expect(await trx.schema.hasColumn('page', 'owner_user_id')).to.equal(false);

      const memberships = await trx('page_membership')
        .whereIn('page_id', [root.id, child.id])
        .orderBy('user_id')
        .select('page_id', 'user_id', 'role');

      expect(memberships).to.deep.equal([
        { page_id: root.id, user_id: '2001', role: 'editor' },
        { page_id: root.id, user_id: '2002', role: 'editor' },
        { page_id: root.id, user_id: '2003', role: 'viewer' },
      ]);
    }));
});
