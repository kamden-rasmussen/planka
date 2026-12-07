const { expect } = require('chai');
const initKnex = require('knex');

const knexfile = require('../../../db/knexfile');
const migration = require('../../../db/migrations/20261208000000_page_board');

// Runs the migration down and up again inside a transaction that is rolled back.
describe('Page board (migration)', () => {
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

  it('drops (down) and adds (up) the board column', async () => {
    const trx = await knex.transaction();

    try {
      expect(await trx.schema.hasColumn('page', 'board_id')).to.equal(true);

      await migration.down(trx);
      expect(await trx.schema.hasColumn('page', 'board_id')).to.equal(false);

      await migration.up(trx);
      expect(await trx.schema.hasColumn('page', 'board_id')).to.equal(true);
    } finally {
      await trx.rollback();
    }
  });
});
