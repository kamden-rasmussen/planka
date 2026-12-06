/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { makeRowToModelTransformer } = require('../helpers');

const transformRowToModel = makeRowToModelTransformer(Page);

const defaultFind = (criteria, { sort = 'id' } = {}) => Page.find(criteria).sort(sort);

/* Query methods */

const create = (arrayOfValues) => Page.createEach(arrayOfValues).fetch();

const createOne = (values, { user } = {}) => {
  if (!user) {
    return Page.create({ ...values })
      .fetch()
      .then((page) => ({ page, pageMembership: null }));
  }

  return sails.getDatastore().transaction(async (db) => {
    const page = await Page.create({ ...values })
      .fetch()
      .usingConnection(db);

    const pageMembership = await PageMembership.create({
      pageId: page.id,
      userId: user.id,
      role: PageMembership.Roles.EDITOR,
    })
      .fetch()
      .usingConnection(db);

    return { page, pageMembership };
  });
};

const getByIds = (ids, { sort = ['position', 'id'] } = {}) => defaultFind(ids, { sort });

const getAll = ({ sort = ['position', 'id'] } = {}) => defaultFind({}, { sort });

const getByProjectId = (projectId, { sort = ['position', 'id'] } = {}) =>
  defaultFind(
    {
      projectId,
    },
    { sort },
  );

const getByProjectIds = (projectIds, { sort = ['position', 'id'] } = {}) =>
  defaultFind(
    {
      projectId: projectIds,
    },
    { sort },
  );

// parentId === null means root pages of the project
const getByProjectIdAndParentId = (
  projectId,
  parentId,
  { exceptIdOrIds, sort = ['position', 'id'] } = {},
) => {
  const criteria = {
    projectId,
    parentId,
  };

  if (exceptIdOrIds) {
    criteria.id = {
      '!=': exceptIdOrIds,
    };
  }

  return defaultFind(criteria, { sort });
};

const getDescendantsByIds = async (ids) => {
  const idsArray = _.isArray(ids) ? ids : [ids];

  if (idsArray.length === 0) {
    return [];
  }

  const queryResult = await sails.sendNativeQuery(
    `WITH RECURSIVE descendant AS (
      SELECT * FROM page WHERE parent_id = ANY($1::bigint[])
      UNION ALL
      SELECT page.* FROM page JOIN descendant ON page.parent_id = descendant.id
    )
    SELECT * FROM descendant ORDER BY position, id`,
    [idsArray],
  );

  return queryResult.rows.map((row) => transformRowToModel(row));
};

const getOneById = (id, { projectId } = {}) => {
  const criteria = {
    id,
  };

  if (projectId) {
    criteria.projectId = projectId;
  }

  return Page.findOne(criteria);
};

const update = (criteria, values) => Page.update(criteria).set(values).fetch();

const updateOne = (criteria, values) => Page.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => Page.destroy(criteria).fetch();

const deleteOne = (criteria) => Page.destroyOne(criteria);

module.exports = {
  create,
  createOne,
  getByIds,
  getAll,
  getByProjectId,
  getByProjectIds,
  getByProjectIdAndParentId,
  getDescendantsByIds,
  getOneById,
  update,
  updateOne,
  deleteOne,
  delete: delete_,
};
