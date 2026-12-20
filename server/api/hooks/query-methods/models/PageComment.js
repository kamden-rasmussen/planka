/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria) => PageComment.find(criteria).sort('id');

/* Query methods */

const createOne = (values) => PageComment.create({ ...values }).fetch();

const getByPageId = (pageId) =>
  defaultFind({
    pageId,
  });

const getByParentId = (parentId) =>
  defaultFind({
    parentId,
  });

const getOneById = (id) => PageComment.findOne(id);

const updateOne = (criteria, values) => PageComment.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => PageComment.destroy(criteria).fetch();

const deleteOne = (criteria) => PageComment.destroyOne(criteria);

module.exports = {
  createOne,
  getByPageId,
  getByParentId,
  getOneById,
  updateOne,
  deleteOne,
  delete: delete_,
};
