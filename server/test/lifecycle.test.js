const dotenv = require('dotenv');
const initKnex = require('knex');
const sails = require('sails');
const rc = require('sails/accessible/rc');

process.env.NODE_ENV = 'test';

// The test database is wiped and migrated before the tests run, so it must be a dedicated one.
// Example: TEST_DATABASE_URL=postgresql://postgres@localhost:55432/planka_test npm test
const prepareEnvironment = () => {
  dotenv.config({ quiet: true });

  if (!process.env.TEST_DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL must be set to a dedicated (disposable) PostgreSQL database',
    );
  }

  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:1337';
  process.env.SECRET_KEY = process.env.SECRET_KEY || 'test-secret-key';
  process.env.DEFAULT_ADMIN_EMAIL = '';
};

const resetDatabase = async () => {
  // eslint-disable-next-line global-require
  const knexfile = require('../db/knexfile');

  const knex = initKnex({
    ...knexfile,
    connection: {
      ...knexfile.connection,
      connectionString: process.env.TEST_DATABASE_URL,
    },
  });

  try {
    await knex.raw('DROP SCHEMA public CASCADE');
    await knex.raw('CREATE SCHEMA public');
    await knex.migrate.latest();
    await knex.seed.run();
  } finally {
    await knex.destroy();
  }
};

before(async function beforeCallback() {
  this.timeout(60000);

  prepareEnvironment();
  await resetDatabase();

  await new Promise((resolve, reject) => {
    sails.lift(
      {
        ...rc('sails'),
        port: 0,
        hooks: {
          ...rc('sails').hooks,
          watcher: false,
        },
      },
      (error) => (error ? reject(error) : resolve()),
    );
  });
});

after(function afterCallback(done) {
  sails.lower(done);
});
