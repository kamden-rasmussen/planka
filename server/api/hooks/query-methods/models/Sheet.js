/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const defaultFind = (criteria, { sort = 'id' } = {}) => Sheet.find(criteria).sort(sort);

/* Query methods */

const create = (arrayOfValues) => Sheet.createEach(arrayOfValues).fetch();

const createOne = (values) => Sheet.create({ ...values }).fetch();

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

const getByBoardIds = (boardIds) =>
  defaultFind({
    boardId: boardIds,
  });

const getOneById = (id, { projectId } = {}) => {
  const criteria = {
    id,
  };

  if (projectId) {
    criteria.projectId = projectId;
  }

  return Sheet.findOne(criteria);
};

// The JSON snapshot of the sheet (see the swagger of `PATCH /sheets/:id`), null if there is none
const getDataById = async (id) => {
  const queryResult = await sails.sendNativeQuery('SELECT data FROM sheet WHERE id = $1', [id]);

  return queryResult.rows.length > 0 ? queryResult.rows[0].data || null : null;
};

const setDataById = (id, data) =>
  sails.sendNativeQuery('UPDATE sheet SET data = $1::jsonb WHERE id = $2', [
    data === null ? null : JSON.stringify(data),
    id,
  ]);

// The persisted Yjs document (see utils/collab.js), `state` is a Uint8Array
const setYjsStateById = (id, state) =>
  sails.sendNativeQuery('UPDATE sheet SET yjs_state = $1 WHERE id = $2', [Buffer.from(state), id]);

const update = (criteria, values) => Sheet.update(criteria).set(values).fetch();

const updateOne = (criteria, values) => Sheet.updateOne(criteria).set({ ...values });

// eslint-disable-next-line no-underscore-dangle
const delete_ = (criteria) => Sheet.destroy(criteria).fetch();

const deleteOne = (criteria) => Sheet.destroyOne(criteria);

module.exports = {
  create,
  createOne,
  getByIds,
  getAll,
  getByProjectId,
  getByProjectIds,
  getByOwnerUserId,
  getByBoardIds,
  getOneById,
  getDataById,
  setDataById,
  setYjsStateById,
  update,
  updateOne,
  deleteOne,
  delete: delete_,
};
