/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria) => PageMembership.find(criteria).sort('id');

/* Query methods */

const createOne = (values) => PageMembership.create({ ...values }).fetch();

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

const getOneById = (id) => PageMembership.findOne(id);

const getOneByPageIdAndUserId = (pageId, userId) =>
  PageMembership.findOne({
    pageId,
    userId,
  });

const updateOne = (criteria, values) => PageMembership.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => PageMembership.destroy(criteria).fetch();

const deleteOne = (criteria) => PageMembership.destroyOne(criteria);

module.exports = {
  createOne,
  getByIds,
  getByPageId,
  getByPageIds,
  getByUserId,
  getOneById,
  getOneByPageIdAndUserId,
  updateOne,
  deleteOne,
  delete: delete_,
};
