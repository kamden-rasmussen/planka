/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria) => PagePermission.find(criteria).sort('id');

/* Query methods */

const create = (arrayOfValues) => PagePermission.createEach(arrayOfValues).fetch();

const createOne = (values) => PagePermission.create({ ...values }).fetch();

const getByIds = (ids) => defaultFind(ids);

const getByPageId = (pageId) =>
  defaultFind({
    pageId,
  });

const getByPageIds = (pageIds) =>
  defaultFind({
    pageId: pageIds,
  });

const getByUserId = (userId) =>
  defaultFind({
    userId,
  });

const getByPageIdsAndUserId = (pageIds, userId) =>
  defaultFind({
    pageId: pageIds,
    userId,
  });

const getOneById = (id) => PagePermission.findOne(id);

const getOneByPageIdAndUserId = (pageId, userId) =>
  PagePermission.findOne({
    pageId,
    userId,
  });

const updateOne = (criteria, values) => PagePermission.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => PagePermission.destroy(criteria).fetch();

const deleteOne = (criteria) => PagePermission.destroyOne(criteria);

module.exports = {
  create,
  createOne,
  getByIds,
  getByPageId,
  getByPageIds,
  getByUserId,
  getByPageIdsAndUserId,
  getOneById,
  getOneByPageIdAndUserId,
  updateOne,
  deleteOne,
  delete: delete_,
};
