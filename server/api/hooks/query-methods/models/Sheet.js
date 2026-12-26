/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The Yjs document and the JSON snapshot are not part of a sheet item (see `getDataById`)
const omitContent = (record) => (record ? _.omit(record, ['data', 'yjs_state']) : record);

const omitContents = (records) => records.map(omitContent);

const defaultFind = async (criteria, { sort = 'id' } = {}) =>
  omitContents(await Sheet.find(criteria).sort(sort));

/* Query methods */

const create = async (arrayOfValues) => omitContents(await Sheet.createEach(arrayOfValues).fetch());

const createOne = async (values) => omitContent(await Sheet.create({ ...values }).fetch());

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

const getByBoardIds = (boardIds, { boardMembersCanWrite } = {}) =>
  defaultFind({
    boardId: boardIds,
    ...(boardMembersCanWrite && { boardMembersCanWrite: true }),
  });

// Whether any sheet of the projects lets the members of its board edit it
const hasBoardWriteSheetsByProjectIds = async (projectIds) =>
  (await Sheet.count({
    projectId: projectIds,
    boardMembersCanWrite: true,
  })) > 0;

// The tabs of the sheets
const getByParentIds = (parentIds, { sort = ['position', 'id'] } = {}) =>
  defaultFind(
    {
      parentId: parentIds,
    },
    { sort },
  );

const getOneById = async (id, { projectId } = {}) => {
  const criteria = {
    id,
  };

  if (projectId) {
    criteria.projectId = projectId;
  }

  return omitContent(await Sheet.findOne(criteria));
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

const update = async (criteria, values) =>
  omitContents(await Sheet.update(criteria).set(values).fetch());

const updateOne = async (criteria, values) =>
  omitContent(await Sheet.updateOne(criteria).set({ ...values }));

// eslint-disable-next-line no-underscore-dangle
const delete_ = async (criteria) => omitContents(await Sheet.destroy(criteria).fetch());

const deleteOne = async (criteria) => omitContent(await Sheet.destroyOne(criteria));

module.exports = {
  create,
  createOne,
  getByIds,
  getAll,
  getByProjectId,
  getByProjectIds,
  getByOwnerUserId,
  getByBoardIds,
  hasBoardWriteSheetsByProjectIds,
  getByParentIds,
  getOneById,
  getDataById,
  setDataById,
  setYjsStateById,
  update,
  updateOne,
  deleteOne,
  delete: delete_,
};
