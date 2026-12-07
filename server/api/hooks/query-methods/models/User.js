/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { makeRowToModelTransformer, makeWhereQueryBuilder } = require('../helpers');

const hasAvatarChanged = (avatar, prevAvatar) => {
  if (!avatar && !prevAvatar) {
    return false;
  }

  if (!avatar || !prevAvatar) {
    return true;
  }

  return avatar.uploadedFileId !== prevAvatar.uploadedFileId;
};

const buildWhereQuery = makeWhereQueryBuilder(User);
const transformRowToModel = makeRowToModelTransformer(User);

const defaultFind = (criteria) => User.find(criteria).sort('id');

/* Query methods */

const createOne = async (values) => {
  const { activeUsersLimit } = await InternalConfig.qm.getOneMain();

  if (activeUsersLimit !== null) {
    return sails.getDatastore().transaction(async (db) => {
      const queryResult = await sails
        .sendNativeQuery('SELECT NULL FROM user_account WHERE is_deactivated = $1 FOR UPDATE', [
          false,
        ])
        .usingConnection(db);

      if (queryResult.rowCount >= activeUsersLimit) {
        throw 'activeLimitReached';
      }

      return User.create({ ...values })
        .fetch()
        .usingConnection(db);
    });
  }

  return User.create({ ...values }).fetch();
};

const getByIds = (ids, { withDeactivated = true } = {}) => {
  const criteria = {
    id: ids,
  };

  if (!withDeactivated) {
    criteria.isDeactivated = false;
  }

  return defaultFind(criteria);
};

const getAll = ({ roleOrRoles, isDeactivated } = {}) =>
  defaultFind({
    isDeactivated,
    role: roleOrRoles,
  });

// Active users matching the search (case-insensitive prefix of name, username and, optionally,
// email), restricted to `userIds` unless it is null (all active users).
const getActiveBySearch = async ({
  userIds = null,
  search = '',
  includeEmail = false,
  limit = 20,
} = {}) => {
  if (userIds && userIds.length === 0) {
    return [];
  }

  const queryValues = [];
  let query = 'SELECT id FROM user_account WHERE is_deactivated = FALSE';

  if (userIds) {
    const inValues = userIds.map((userId) => {
      queryValues.push(userId);
      return `$${queryValues.length}`;
    });

    query += ` AND id IN (${inValues.join(', ')})`;
  }

  const term = search.trim();

  if (term) {
    queryValues.push(`${term.replace(/[\\%_]/g, '\\$&')}%`);
    const param = `$${queryValues.length}`;
    const columns = ['name', 'username'];

    if (includeEmail) {
      columns.push('email');
    }

    query += ` AND (${columns.map((column) => `${column} ILIKE ${param}`).join(' OR ')})`;
  }

  queryValues.push(limit);
  query += ` ORDER BY name, id LIMIT $${queryValues.length}`;

  const queryResult = await sails.sendNativeQuery(query, queryValues);
  const users = await getByIds(
    queryResult.rows.map((row) => row.id),
    { withDeactivated: false },
  );

  const order = queryResult.rows.map((row) => row.id);
  return _.sortBy(users, (user) => order.indexOf(user.id));
};

const getOneById = (id, { withDeactivated = true } = {}) => {
  const criteria = {
    id,
  };

  if (!withDeactivated) {
    criteria.isDeactivated = false;
  }

  return User.findOne(criteria);
};

const getOneByEmail = (email) =>
  User.findOne({
    email: email.toLowerCase(),
  });

const getOneActiveByEmailOrUsername = (emailOrUsername) => {
  const fieldName = emailOrUsername.includes('@') ? 'email' : 'username';

  return User.findOne({
    [fieldName]: emailOrUsername.toLowerCase(),
    isDeactivated: false,
  });
};

const getOneActiveByApiKeyHash = (apiKeyHash) =>
  User.findOne({
    apiKeyHash,
    isDeactivated: false,
  });

const updateOne = async (criteria, values) => {
  const { activeUsersLimit } = await InternalConfig.qm.getOneMain();
  const enforceActiveLimit = values.isDeactivated === false && activeUsersLimit !== null;

  if (!_.isUndefined(values.avatar) || enforceActiveLimit) {
    return sails.getDatastore().transaction(async (db) => {
      if (enforceActiveLimit) {
        const queryResult = await sails
          .sendNativeQuery('SELECT NULL FROM user_account WHERE is_deactivated = $1 FOR UPDATE', [
            false,
          ])
          .usingConnection(db);

        if (queryResult.rowCount >= activeUsersLimit) {
          throw 'activeLimitReached';
        }
      }

      let prev;
      if (!_.isUndefined(values.avatar)) {
        const [whereQuery, whereQueryValues] = buildWhereQuery(criteria);

        const queryResult = await sails
          .sendNativeQuery(
            `SELECT avatar FROM user_account WHERE ${whereQuery} LIMIT 1 FOR UPDATE`,
            whereQueryValues,
          )
          .usingConnection(db);

        if (queryResult.rowCount === 0) {
          return { user: null };
        }

        prev = transformRowToModel(queryResult.rows[0]);
      }

      const user = await User.updateOne(criteria)
        .set({ ...values })
        .usingConnection(db);

      let uploadedFile;
      if (!_.isUndefined(values.avatar) && hasAvatarChanged(user.avatar, prev.avatar)) {
        if (prev.avatar) {
          const queryResult = await sails
            .sendNativeQuery(
              'UPDATE uploaded_file SET references_total = CASE WHEN references_total > 1 THEN references_total - 1 END, updated_at = $1 WHERE id = $2 RETURNING *',
              [new Date().toISOString(), prev.avatar.uploadedFileId],
            )
            .usingConnection(db);

          uploadedFile = UploadedFile.qm.transformRowToModel(queryResult.rows[0]);
        }

        if (user.avatar) {
          const queryResult = await sails
            .sendNativeQuery(
              'UPDATE uploaded_file SET references_total = references_total + 1, updated_at = $1 WHERE id = $2 AND references_total IS NOT NULL',
              [new Date().toISOString(), user.avatar.uploadedFileId],
            )
            .usingConnection(db);

          if (queryResult.rowCount === 0) {
            throw 'uploadedFileNotFound';
          }
        }
      }

      return { user, uploadedFile };
    });
  }

  const user = await User.updateOne(criteria).set({ ...values });
  return { user };
};

const deleteOne = (criteria) =>
  sails.getDatastore().transaction(async (db) => {
    const user = await User.destroyOne(criteria).usingConnection(db);

    let uploadedFile;
    if (user.avatar) {
      const queryResult = await sails
        .sendNativeQuery(
          'UPDATE uploaded_file SET references_total = CASE WHEN references_total > 1 THEN references_total - 1 END, updated_at = $1 WHERE id = $2 RETURNING *',
          [new Date().toISOString(), user.avatar.uploadedFileId],
        )
        .usingConnection(db);

      uploadedFile = UploadedFile.qm.transformRowToModel(queryResult.rows[0]);
    }

    return { user, uploadedFile };
  });

module.exports = {
  createOne,
  getByIds,
  getAll,
  getActiveBySearch,
  getOneById,
  getOneByEmail,
  getOneActiveByEmailOrUsername,
  getOneActiveByApiKeyHash,
  updateOne,
  deleteOne,
};
