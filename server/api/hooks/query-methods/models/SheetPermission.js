/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria) => SheetPermission.find(criteria).sort('id');

/* Query methods */

const create = (arrayOfValues) => SheetPermission.createEach(arrayOfValues).fetch();

const createOne = (values) => SheetPermission.create({ ...values }).fetch();

const getByIds = (ids) => defaultFind(ids);

const getBySheetId = (sheetId) =>
  defaultFind({
    sheetId,
  });

const getBySheetIds = (sheetIds) =>
  defaultFind({
    sheetId: sheetIds,
  });

const getByUserId = (userId) =>
  defaultFind({
    userId,
  });

const getBySheetIdsAndUserId = (sheetIds, userId) =>
  defaultFind({
    sheetId: sheetIds,
    userId,
  });

const getOneById = (id) => SheetPermission.findOne(id);

const getOneBySheetIdAndUserId = (sheetId, userId) =>
  SheetPermission.findOne({
    sheetId,
    userId,
  });

const updateOne = (criteria, values) => SheetPermission.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => SheetPermission.destroy(criteria).fetch();

const deleteOne = (criteria) => SheetPermission.destroyOne(criteria);

module.exports = {
  create,
  createOne,
  getByIds,
  getBySheetId,
  getBySheetIds,
  getByUserId,
  getBySheetIdsAndUserId,
  getOneById,
  getOneBySheetIdAndUserId,
  updateOne,
  deleteOne,
  delete: delete_,
};
