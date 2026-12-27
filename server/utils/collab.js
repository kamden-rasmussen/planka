/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * In-memory Yjs documents of the objects (pages, sheets, ...) that are open, for real-time
 * co-editing. Generic over the object type: rooms are keyed by (type, id).
 *
 * A type is registered with registerType(type, config):
 *   table          - the table holding the `yjs_state` bytea column
 *   roomPrefix     - socket room prefix; the room of an object is `<roomPrefix>:<id>`
 *   idKey          - key carrying the id in broadcast payloads (e.g. `pageId`)
 *   events         - { UPDATE, AWARENESS, RESET } socket event names
 *   getPermissions - async (id, userId) => { canRead, canWrite }
 *
 * - One room per open object, loaded from `<table>.yjs_state`, freed when its last socket leaves.
 * - Sockets join the `<roomPrefix>:<id>` socket room; document and awareness updates are relayed
 *   to the other sockets of that room.
 * - The document is written back to `yjs_state` at most SAVE_DELAY after a change, and when
 *   the last socket leaves or disconnects.
 * - Permissions are re-checked on every document and awareness update (no read: 404, no write:
 *   403). Members that lose read access are removed from the room by removeReaders (called by
 *   the access-change fan-out), and by a periodic re-check of all members (SWEEP_INTERVAL).
 */

const Y = require('yjs');
const awarenessProtocol = require('y-protocols/awareness');

const SAVE_DELAY = 2000;
const SWEEP_INTERVAL = 10000;

const types = new Map(); // type -> config

const rooms = new Map(); // key -> room
const loadingRooms = new Map(); // key -> Promise<room>
const resetCounters = new Map(); // key -> number, invalidates rooms being loaded
const socketKeys = new Map(); // socketId -> Set<key>
const resets = new Map(); // key -> Promise of the reset in progress
const mutationLocks = new Map(); // key -> Promise, serializes the server-side mutations of a doc

const getKey = (type, id) => `${type}:${id}`;

const registerType = (type, config) => {
  types.set(type, config);
};

const getConfig = (type) => {
  const config = types.get(type);

  if (!config) {
    throw new Error(`Unknown collab type: ${type}`);
  }

  return config;
};

const getRoomName = (type, id) => `${getConfig(type).roomPrefix}:${id}`;

const getPayload = (type, id, update) => ({
  [getConfig(type).idKey]: id,
  ...(update === undefined ? {} : { update }),
});

let sweepInterval = null;

const encode = (buffer) => Buffer.from(buffer).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

const isDocEmpty = (doc) => doc.store.clients.size === 0;

const loadState = async (type, id) => {
  const { rows } = await sails.sendNativeQuery(
    `SELECT yjs_state FROM ${getConfig(type).table} WHERE id = $1`,
    [id],
  );

  return rows.length > 0 && rows[0].yjs_state ? rows[0].yjs_state : null;
};

const writeState = (type, id, state) =>
  sails.sendNativeQuery(`UPDATE ${getConfig(type).table} SET yjs_state = $1 WHERE id = $2`, [
    state && Buffer.from(state),
    id,
  ]);

const flush = async (room) => {
  if (room.saveTimeout) {
    clearTimeout(room.saveTimeout);
    room.saveTimeout = null; // eslint-disable-line no-param-reassign
  }

  if (!room.isDirty || room.isClosed) {
    return room.savePromise;
  }

  room.isDirty = false; // eslint-disable-line no-param-reassign

  const state = Y.encodeStateAsUpdate(room.doc);

  // eslint-disable-next-line no-param-reassign
  room.savePromise = Promise.resolve(room.savePromise)
    .then(() => writeState(room.type, room.id, state))
    .catch((error) => {
      sails.log.error(`Could not save the document of ${room.type} ${room.id}: ${error}`);
    });

  return room.savePromise;
};

const scheduleSave = (room) => {
  room.isDirty = true; // eslint-disable-line no-param-reassign

  if (!room.saveTimeout) {
    // eslint-disable-next-line no-param-reassign
    room.saveTimeout = setTimeout(() => {
      room.saveTimeout = null; // eslint-disable-line no-param-reassign
      flush(room);
    }, SAVE_DELAY);
  }
};

const broadcastAwarenessRemoval = (room, clientIds) => {
  if (clientIds.length === 0) {
    return;
  }

  awarenessProtocol.removeAwarenessStates(room.awareness, clientIds, 'server');

  sails.sockets.broadcast(
    getRoomName(room.type, room.id),
    getConfig(room.type).events.AWARENESS,
    getPayload(
      room.type,
      room.id,
      encode(awarenessProtocol.encodeAwarenessUpdate(room.awareness, clientIds)),
    ),
  );
};

const createRoom = (type, id, state) => {
  const doc = new Y.Doc({
    gc: true,
  });

  if (state) {
    Y.applyUpdate(doc, new Uint8Array(state));
  }

  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server is not a participant

  const room = {
    type,
    id,
    doc,
    awareness,
    members: new Map(), // socketId -> { userId, canRead, canWrite, clientIds }
    initSocketId: null,
    isDirty: false,
    isClosed: false,
    saveTimeout: null,
    savePromise: null,
  };

  awareness.on('update', ({ added, updated, removed }, origin) => {
    const member = room.members.get(origin);

    if (member) {
      added.concat(updated).forEach((clientId) => member.clientIds.add(clientId));
      removed.forEach((clientId) => member.clientIds.delete(clientId));
    } else if (origin === 'timeout' && removed.length > 0) {
      // A client stopped renewing its awareness state (crashed tab, lost connection)
      sails.sockets.broadcast(
        getRoomName(type, id),
        getConfig(type).events.AWARENESS,
        getPayload(type, id, encode(awarenessProtocol.encodeAwarenessUpdate(awareness, removed))),
      );
    }
  });

  return room;
};

const getRoom = async (type, id) => {
  const key = getKey(type, id);

  // The stored state is about to be cleared: loading it now would bring the old content back
  while (resets.has(key)) {
    // eslint-disable-next-line no-await-in-loop
    await resets.get(key).catch(() => {});
  }

  if (rooms.has(key)) {
    return rooms.get(key);
  }

  if (!loadingRooms.has(key)) {
    const promise = (async () => {
      let room;

      // A reset while loading makes the loaded state stale
      do {
        const resetCounter = resetCounters.get(key);
        // eslint-disable-next-line no-await-in-loop
        const state = await loadState(type, id);

        if (resetCounters.get(key) === resetCounter) {
          room = createRoom(type, id, state);
        }
      } while (!room);

      rooms.set(key, room);
      loadingRooms.delete(key);

      return room;
    })();

    promise.catch(() => loadingRooms.delete(key));
    loadingRooms.set(key, promise);
  }

  return loadingRooms.get(key);
};

const closeRoom = (room) => {
  room.isClosed = true; // eslint-disable-line no-param-reassign

  if (room.saveTimeout) {
    clearTimeout(room.saveTimeout);
    room.saveTimeout = null; // eslint-disable-line no-param-reassign
  }

  room.awareness.destroy();
  room.doc.destroy();

  const key = getKey(room.type, room.id);

  if (rooms.get(key) === room) {
    rooms.delete(key);
  }

  if (rooms.size === 0 && sweepInterval) {
    clearInterval(sweepInterval);
    sweepInterval = null;
  }
};

const untrackSocket = (socketId, key) => {
  const keys = socketKeys.get(socketId);

  if (keys) {
    keys.delete(key);
  }
};

// Removes a socket from a room. The room is saved and freed when nobody is left.
const removeMember = async (room, socketId, { isLeave = true } = {}) => {
  const member = room.members.get(socketId);

  if (!member) {
    return;
  }

  room.members.delete(socketId);
  untrackSocket(socketId, getKey(room.type, room.id));

  if (isLeave) {
    sails.sockets.leave(socketId, getRoomName(room.type, room.id));
  }

  broadcastAwarenessRemoval(room, [...member.clientIds]);

  if (room.initSocketId === socketId) {
    // eslint-disable-next-line no-param-reassign
    room.initSocketId = null;

    if (isDocEmpty(room.doc) && room.members.size > 0) {
      // The client that was to build the document left without doing it: let another one do it
      sails.sockets.broadcast(
        getRoomName(room.type, room.id),
        getConfig(room.type).events.RESET,
        getPayload(room.type, room.id),
      );
    }
  }

  if (room.members.size === 0) {
    await flush(room);
    closeRoom(room);
  }
};

const handleDisconnect = (socketId) => {
  const keys = socketKeys.get(socketId);
  socketKeys.delete(socketId);

  if (!keys) {
    return;
  }

  keys.forEach((key) => {
    const room = rooms.get(key);

    if (room) {
      removeMember(room, socketId, {
        isLeave: false,
      }).catch((error) => sails.log.error(error));
    }
  });
};

const checkPermissions = async (type, id, userId) => {
  const { canRead, canWrite } = await getConfig(type).getPermissions(id, userId);

  return {
    canRead: !!canRead,
    canWrite: !!(canRead && canWrite),
  };
};

const refreshMember = async (room, socketId, member) => {
  const { canRead, canWrite } = await checkPermissions(room.type, room.id, member.userId);

  Object.assign(member, {
    canRead,
    canWrite,
  });

  if (!canRead) {
    await removeMember(room, socketId);
  }

  return member;
};

const sweep = async () => {
  // eslint-disable-next-line no-restricted-syntax
  for (const room of [...rooms.values()]) {
    // eslint-disable-next-line no-restricted-syntax
    for (const [socketId, member] of [...room.members.entries()]) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await refreshMember(room, socketId, member);
      } catch (error) {
        sails.log.error(error);
      }
    }
  }
};

const ensureSweep = () => {
  if (!sweepInterval) {
    sweepInterval = setInterval(() => {
      sweep().catch((error) => sails.log.error(error));
    }, SWEEP_INTERVAL);

    sweepInterval.unref();
  }
};

// Whether a client's document (`stateVector`, base64) was built from another one than `doc`: the
// content was replaced while it was away. Syncing the two would keep both contents.
const isForeignDoc = (doc, stateVector) => {
  let clientIds;
  try {
    clientIds = [...Y.decodeStateVector(decode(stateVector)).keys()];
  } catch (error) {
    return false;
  }

  if (clientIds.length === 0) {
    return false;
  }

  const serverStateVector = Y.decodeStateVector(Y.encodeStateVector(doc));

  return !clientIds.some((clientId) => serverStateVector.has(clientId));
};

/* Public API */

// `stateVector` (base64, optional) is the joining client's state vector: only the missing part of
// the document is returned then. `needsInit` is given to exactly one writer when the document has
// never been built: that client builds it from the markdown content and pushes it.
// A client that comes back with a document that has been replaced meanwhile (it may have missed the
// reset event) is told to reset, and 'staleDocument' is thrown.
const join = async ({ type, id, req, userId, canWrite, stateVector }) => {
  const key = getKey(type, id);
  const socketId = sails.sockets.getId(req);
  let room;
  do {
    // eslint-disable-next-line no-await-in-loop
    room = await getRoom(type, id);
  } while (room.isClosed);

  if (stateVector && isForeignDoc(room.doc, stateVector)) {
    if (room.members.has(socketId)) {
      await removeMember(room, socketId);
    } else if (room.members.size === 0 && !room.isDirty && !mutationLocks.has(key)) {
      closeRoom(room);
    }

    sails.sockets.broadcast(socketId, getConfig(type).events.RESET, getPayload(type, id));

    throw 'staleDocument';
  }

  sails.sockets.join(req, getRoomName(type, id));

  if (!socketKeys.has(socketId)) {
    socketKeys.set(socketId, new Set());
    req.socket.once('disconnect', () => handleDisconnect(socketId));
  }

  socketKeys.get(socketId).add(key);

  const prevMember = room.members.get(socketId);

  room.members.set(socketId, {
    userId,
    canWrite,
    canRead: true,
    clientIds: prevMember ? prevMember.clientIds : new Set(),
  });

  ensureSweep();

  let needsInit = false;

  if (canWrite && isDocEmpty(room.doc)) {
    if (!room.initSocketId || !room.members.has(room.initSocketId)) {
      room.initSocketId = socketId;
    }

    needsInit = room.initSocketId === socketId;
  }

  let state;
  try {
    state = Y.encodeStateAsUpdate(room.doc, stateVector ? decode(stateVector) : undefined);
  } catch (error) {
    state = Y.encodeStateAsUpdate(room.doc); // invalid state vector: send everything
  }

  const awarenessClientIds = [...room.awareness.getStates().keys()];

  return {
    needsInit,
    canWrite,
    state: encode(state),
    stateVector: encode(Y.encodeStateVector(room.doc)),
    awareness:
      awarenessClientIds.length > 0
        ? encode(awarenessProtocol.encodeAwarenessUpdate(room.awareness, awarenessClientIds))
        : null,
  };
};

const getMember = (type, id, req) => {
  const room = rooms.get(getKey(type, id));
  const socketId = sails.sockets.getId(req);

  return {
    room,
    socketId,
    member: room && room.members.get(socketId),
  };
};

// Users without read access must not learn anything about the page: not even that they have not
// joined its room
const throwIfCannotRead = async (type, id, req) => {
  const userId = req.currentUser && req.currentUser.id;
  const { canRead } = userId ? await checkPermissions(type, id, userId) : { canRead: false };

  if (!canRead) {
    throw 'notFound';
  }
};

// Throws 'notFound' | 'notJoined' | 'notEnoughRights' | 'invalidUpdate'
const update = async ({ type, id, req, update: base64Update }) => {
  const { room, socketId, member } = getMember(type, id, req);

  if (!member) {
    await throwIfCannotRead(type, id, req);
    throw 'notJoined';
  }

  await refreshMember(room, socketId, member);

  if (!member.canRead) {
    throw 'notFound';
  }

  if (!member.canWrite) {
    throw 'notEnoughRights';
  }

  if (room.isClosed) {
    throw 'notJoined'; // reset meanwhile
  }

  try {
    Y.applyUpdate(room.doc, decode(base64Update), socketId);
  } catch (error) {
    throw 'invalidUpdate';
  }

  if (!isDocEmpty(room.doc)) {
    room.initSocketId = null;
  }

  sails.sockets.broadcast(
    getRoomName(type, id),
    getConfig(type).events.UPDATE,
    getPayload(type, id, base64Update),
    req,
  );

  scheduleSave(room);
};

const updateAwareness = async ({ type, id, req, update: base64Update }) => {
  const { member, room, socketId } = getMember(type, id, req);

  if (!member) {
    await throwIfCannotRead(type, id, req);
    throw 'notJoined';
  }

  await refreshMember(room, socketId, member);

  if (!member.canRead) {
    throw 'notFound';
  }

  if (room.isClosed) {
    throw 'notJoined';
  }

  try {
    awarenessProtocol.applyAwarenessUpdate(room.awareness, decode(base64Update), socketId);
  } catch (error) {
    throw 'invalidUpdate';
  }

  sails.sockets.broadcast(
    getRoomName(type, id),
    getConfig(type).events.AWARENESS,
    getPayload(type, id, base64Update),
    req,
  );
};

// Users lost read access to objects: their sockets leave the objects' rooms.
// lostIdsByUserId: { [userId]: id[] }
const removeReaders = async (type, lostIdsByUserId) => {
  // eslint-disable-next-line no-restricted-syntax
  for (const [userId, ids] of Object.entries(lostIdsByUserId)) {
    // eslint-disable-next-line no-restricted-syntax
    for (const id of ids) {
      const room = rooms.get(getKey(type, id));

      if (room) {
        const socketIds = [...room.members.entries()]
          .filter(([, member]) => member.userId === userId)
          .map(([socketId]) => socketId);

        // eslint-disable-next-line no-restricted-syntax
        for (const socketId of socketIds) {
          // eslint-disable-next-line no-await-in-loop
          await removeMember(room, socketId);
        }
      }
    }
  }
};

const leave = async ({ type, id, req }) => {
  const { room, socketId } = getMember(type, id, req);

  if (room) {
    await removeMember(room, socketId);
  } else {
    sails.sockets.leave(req, getRoomName(type, id));
    untrackSocket(socketId, getKey(type, id));
  }
};

// Drops the in-memory documents (deleted objects, or a reset). Sockets are removed from the rooms;
// with `notify`, they are told to rejoin first. `clearState` also erases the stored documents,
// before anyone is told.
const drop = async (type, ids, { notify = false, clearState = false } = {}) => {
  // eslint-disable-next-line no-restricted-syntax
  for (const id of ids) {
    const key = getKey(type, id);

    resetCounters.set(key, (resetCounters.get(key) || 0) + 1);

    let room = rooms.get(key);

    if (!room && loadingRooms.has(key)) {
      // eslint-disable-next-line no-await-in-loop
      room = await loadingRooms.get(key).catch(() => null);
    }

    if (room) {
      closeRoom(room);

      room.members.forEach((_, socketId) => untrackSocket(socketId, key));
      room.members.clear();

      // eslint-disable-next-line no-await-in-loop
      await room.savePromise;
    }

    if (clearState) {
      // eslint-disable-next-line no-await-in-loop
      await writeState(type, id, null);
    }

    const roomName = getRoomName(type, id);

    if (notify) {
      sails.sockets.broadcast(roomName, getConfig(type).events.RESET, getPayload(type, id));
    }

    sails.sockets.removeRoomMembersFromRooms(roomName, roomName);
  }
};

// The content was replaced through the API: the document is rebuilt from it
const reset = async (type, id) => {
  const key = getKey(type, id);

  const promise = Promise.resolve(resets.get(key))
    .catch(() => {})
    .then(() =>
      drop(type, [id], {
        notify: true,
        clearState: true,
      }),
    );

  resets.set(key, promise);

  try {
    await promise;
  } finally {
    if (resets.get(key) === promise) {
      resets.delete(key);
    }
  }
};

// Current state of an object's document (the in-memory one if open), or null
const getState = async (type, id) => {
  const room = rooms.get(getKey(type, id));

  if (room && !room.isClosed) {
    return Y.encodeStateAsUpdate(room.doc);
  }

  return loadState(type, id);
};

const copyState = async (type, fromId, toId) => {
  const state = await getState(type, fromId);

  if (state) {
    await writeState(type, toId, state);
  }
};

const isRangeCovered = (items, clock, length) =>
  items.some((item) => item.clock <= clock && item.clock + item.len >= clock + length);

// Whether `snapshot` (base64 Yjs snapshot of a client's document: state vector and delete set)
// includes everything the object's current document has: every struct and every deletion. The
// client's snapshot of an older document must not replace the content of a newer one.
// Objects without an open room are compared with their stored state.
const isSnapshotCurrent = async (type, id, base64Snapshot) => {
  let clientSnapshot;

  try {
    clientSnapshot = Y.decodeSnapshot(decode(base64Snapshot));
  } catch (error) {
    return false;
  }

  const room = rooms.get(getKey(type, id));
  let doc = room && !room.isClosed ? room.doc : null;
  let isTemporary = false;

  if (!doc) {
    const state = await loadState(type, id);

    if (state) {
      doc = new Y.Doc({ gc: false });
      isTemporary = true;
      Y.applyUpdate(doc, new Uint8Array(state));
    }
  }

  // Nothing to compare with (the content was replaced, the document not rebuilt yet): only a client
  // that has no document either is current
  if (!doc || isDocEmpty(doc)) {
    if (isTemporary) {
      doc.destroy();
    }

    return clientSnapshot.sv.size === 0;
  }

  try {
    const serverSnapshot = Y.snapshot(doc);

    const hasAllStructs = [...serverSnapshot.sv.entries()].every(
      ([clientId, clock]) => (clientSnapshot.sv.get(clientId) || 0) >= clock,
    );

    return (
      hasAllStructs &&
      [...serverSnapshot.ds.clients.entries()].every(([clientId, items]) => {
        const clientItems = [...(clientSnapshot.ds.clients.get(clientId) || [])];

        return items.every((item) => isRangeCovered(clientItems, item.clock, item.len));
      })
    );
  } finally {
    if (isTemporary) {
      doc.destroy();
    }
  }
};

// Applies a server-side change (the REST API) to an object's document, atomically and in order.
// `fn(scratchDoc)` works on a copy of the document and may throw: nothing is applied then. Its
// changes are applied to the live document (loaded if no one has it open), relayed to the sockets
// of the room as a normal document update and persisted. `read(doc)` (optional) is called with
// the resulting live document. Resolves to `{ result, read }`. A document that was loaded only for
// the change is saved and freed.
const mutate = (type, id, fn, read) => {
  const key = getKey(type, id);

  const run = async () => {
    const room = await getRoom(type, id);

    try {
      const scratch = new Y.Doc({ gc: false });
      Y.applyUpdate(scratch, Y.encodeStateAsUpdate(room.doc));

      const stateVector = Y.encodeStateVector(room.doc);
      const result = await fn(scratch);
      const changes = Y.encodeStateAsUpdate(scratch, stateVector);

      scratch.destroy();

      Y.applyUpdate(room.doc, changes, 'api');
      room.initSocketId = null;

      sails.sockets.broadcast(
        getRoomName(type, id),
        getConfig(type).events.UPDATE,
        getPayload(type, id, encode(changes)),
      );

      scheduleSave(room);

      return { result, read: read ? read(room.doc) : undefined };
    } finally {
      if (room.members.size === 0 && !room.isClosed) {
        await flush(room);

        if (room.members.size === 0) {
          closeRoom(room);
        }
      }
    }
  };

  const previous = mutationLocks.get(key) || Promise.resolve();
  const promise = previous.catch(() => null).then(run);

  mutationLocks.set(key, promise);

  const cleanup = () => {
    if (mutationLocks.get(key) === promise) {
      mutationLocks.delete(key);
    }
  };

  promise.then(cleanup, cleanup);

  return promise;
};

const flushAll = () => Promise.all([...rooms.values()].map((room) => flush(room)));

// The module API bound to one type, with plain `id` arguments
const forType = (type) => ({
  type,
  getRoomName: (id) => getRoomName(type, id),
  join: (params) => join({ ...params, type }),
  update: (params) => update({ ...params, type }),
  updateAwareness: (params) => updateAwareness({ ...params, type }),
  leave: (params) => leave({ ...params, type }),
  removeReaders: (lostIdsByUserId) => removeReaders(type, lostIdsByUserId),
  drop: (ids, options) => drop(type, ids, options),
  reset: (id) => reset(type, id),
  getState: (id) => getState(type, id),
  isSnapshotCurrent: (id, base64Snapshot) => isSnapshotCurrent(type, id, base64Snapshot),
  copyState: (fromId, toId) => copyState(type, fromId, toId),
  getRoom: (id) => rooms.get(getKey(type, id)),
  mutate: (id, fn, read) => mutate(type, id, fn, read),
});

module.exports = {
  registerType,
  forType,
  getRoomName,
  join,
  update,
  updateAwareness,
  leave,
  removeReaders,
  drop,
  reset,
  getState,
  isSnapshotCurrent,
  copyState,
  mutate,
  flushAll,
  // for tests
  getRoom: (type, id) => rooms.get(getKey(type, id)),
  sweep,
};
