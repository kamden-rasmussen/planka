/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const { makeRowToModelTransformer } = require('../helpers');

// The Yjs document is not part of a page item (see utils/page-collab.js)
const omitInternal = (record) =>
  record ? _.omit(record, ['yjs_state', 'yjsState', 'undefined']) : record;

const omitInternalFromMany = (records) => records.map(omitInternal);

const transformRowToModel = (row) => omitInternal(makeRowToModelTransformer(Page)(row));

const defaultFind = async (criteria, { sort = 'id' } = {}) =>
  omitInternalFromMany(await Page.find(criteria).sort(sort));

/* Query methods */

const create = async (arrayOfValues) =>
  omitInternalFromMany(await Page.createEach(arrayOfValues).fetch());

const createOne = async (values) => omitInternal(await Page.create({ ...values }).fetch());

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

const getByOwnerUserId = (ownerUserId, { sort = ['position', 'id'] } = {}) =>
  defaultFind(
    {
      ownerUserId,
    },
    { sort },
  );

const getRootsByBoardIds = (boardIds, { boardMembersCanWrite } = {}) =>
  defaultFind({
    boardId: boardIds,
    parentId: null,
    ...(boardMembersCanWrite && { boardMembersCanWrite: true }),
  });

// Whether any root page of the projects lets the members of its board edit it
const hasBoardWriteRootsByProjectIds = async (projectIds) =>
  (await Page.count({
    projectId: projectIds,
    parentId: null,
    boardMembersCanWrite: true,
  })) > 0;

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

// The ancestors of a page, closest first
const getAncestorsById = async (id) => {
  const queryResult = await sails.sendNativeQuery(
    `WITH RECURSIVE ancestor AS (
      SELECT parent.*, 1 AS depth FROM page JOIN page AS parent ON parent.id = page.parent_id
      WHERE page.id = $1
      UNION ALL
      SELECT page.*, ancestor.depth + 1 FROM page JOIN ancestor ON page.id = ancestor.parent_id
      WHERE ancestor.depth < 1000
    )
    SELECT * FROM ancestor ORDER BY depth`,
    [id],
  );

  return queryResult.rows.map((row) => transformRowToModel(_.omit(row, 'depth')));
};

const getOneById = async (id, { projectId } = {}) => {
  const criteria = {
    id,
  };

  if (projectId) {
    criteria.projectId = projectId;
  }

  return omitInternal(await Page.findOne(criteria));
};

const update = async (criteria, values) =>
  omitInternalFromMany(await Page.update(criteria).set(values).fetch());

const updateOne = async (criteria, values) =>
  omitInternal(await Page.updateOne(criteria).set({ ...values }));

// eslint-disable-next-line no-underscore-dangle
const delete_ = async (criteria) => omitInternalFromMany(await Page.destroy(criteria).fetch());

const deleteOne = async (criteria) => omitInternal(await Page.destroyOne(criteria));

module.exports = {
  create,
  createOne,
  getByIds,
  getAll,
  getByProjectId,
  getByProjectIds,
  getByOwnerUserId,
  getRootsByBoardIds,
  hasBoardWriteRootsByProjectIds,
  getByProjectIdAndParentId,
  getDescendantsByIds,
  getAncestorsById,
  getOneById,
  update,
  updateOne,
  deleteOne,
  delete: delete_,
};
