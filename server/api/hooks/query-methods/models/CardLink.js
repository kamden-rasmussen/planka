/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria) => CardLink.find(criteria).sort('id');

/* Query methods */

const create = (arrayOfValues) => CardLink.createEach(arrayOfValues).fetch();

const createOne = (values) => CardLink.create({ ...values }).fetch();

const getByIds = (ids) => defaultFind(ids);

const getOneById = (id) => CardLink.findOne(id);

const getByCardId = (cardId) =>
  defaultFind({
    cardId,
  });

const getByCardIds = (cardIds) =>
  defaultFind({
    cardId: cardIds,
  });

const getByPageId = (pageId) =>
  defaultFind({
    pageId,
  });

const getBySheetId = (sheetId) =>
  defaultFind({
    sheetId,
  });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => CardLink.destroy(criteria).fetch();

const deleteOne = (criteria) => CardLink.destroyOne(criteria);

module.exports = {
  create,
  createOne,
  getByIds,
  getOneById,
  getByCardId,
  getByCardIds,
  getByPageId,
  getBySheetId,
  deleteOne,
  delete: delete_,
};
