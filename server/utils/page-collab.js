/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * In-memory Yjs documents of the pages that are open, for real-time co-editing.
 *
 * - One room per open page, loaded from `page.yjs_state`, freed when its last socket leaves.
 * - Sockets join the `page-doc:<pageId>` socket room; document and awareness updates are relayed
 *   to the other sockets of that room.
 * - The document is written back to `page.yjs_state` at most SAVE_DELAY after a change, and when
 *   the last socket leaves or disconnects.
 * - Permissions are re-checked on every document and awareness update (no read: 404, no write:
 *   403). Members that lose read access are removed from the room by removeReaders (called by
 *   the access-change fan-out), and by a periodic re-check of all members (SWEEP_INTERVAL).
 */

const Y = require('yjs');
const awarenessProtocol = require('y-protocols/awareness');

const SAVE_DELAY = 2000;
const SWEEP_INTERVAL = 10000;

const Events = {
  UPDATE: 'pageDocUpdate',
  AWARENESS: 'pageAwareness',
  RESET: 'pageDocReset',
};

const rooms = new Map(); // pageId -> room
const loadingRooms = new Map(); // pageId -> Promise<room>
const resetCounters = new Map(); // pageId -> number, invalidates rooms being loaded
const socketPageIds = new Map(); // socketId -> Set<pageId>

let sweepInterval = null;

const getRoomName = (pageId) => `page-doc:${pageId}`;

const encode = (buffer) => Buffer.from(buffer).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

const isDocEmpty = (doc) => doc.store.clients.size === 0;

const loadState = async (pageId) => {
  const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM page WHERE id = $1', [
    pageId,
  ]);

  return rows.length > 0 && rows[0].yjs_state ? rows[0].yjs_state : null;
};

const writeState = (pageId, state) =>
  sails.sendNativeQuery('UPDATE page SET yjs_state = $1 WHERE id = $2', [
    state && Buffer.from(state),
    pageId,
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
    .then(() => writeState(room.pageId, state))
    .catch((error) => {
      sails.log.error(`Could not save the document of page ${room.pageId}: ${error}`);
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

  sails.sockets.broadcast(getRoomName(room.pageId), Events.AWARENESS, {
    pageId: room.pageId,
    update: encode(awarenessProtocol.encodeAwarenessUpdate(room.awareness, clientIds)),
  });
};

const createRoom = (pageId, state) => {
  const doc = new Y.Doc({
    gc: true,
  });

  if (state) {
    Y.applyUpdate(doc, new Uint8Array(state));
  }

  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null); // the server is not a participant

  const room = {
    pageId,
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
      sails.sockets.broadcast(getRoomName(pageId), Events.AWARENESS, {
        pageId,
        update: encode(awarenessProtocol.encodeAwarenessUpdate(awareness, removed)),
      });
    }
  });

  return room;
};

const getRoom = async (pageId) => {
  if (rooms.has(pageId)) {
    return rooms.get(pageId);
  }

  if (!loadingRooms.has(pageId)) {
    const promise = (async () => {
      let room;

      // A reset while loading makes the loaded state stale
      do {
        const resetCounter = resetCounters.get(pageId);
        // eslint-disable-next-line no-await-in-loop
        const state = await loadState(pageId);

        if (resetCounters.get(pageId) === resetCounter) {
          room = createRoom(pageId, state);
        }
      } while (!room);

      rooms.set(pageId, room);
      loadingRooms.delete(pageId);

      return room;
    })();

    promise.catch(() => loadingRooms.delete(pageId));
    loadingRooms.set(pageId, promise);
  }

  return loadingRooms.get(pageId);
};

const closeRoom = (room) => {
  room.isClosed = true; // eslint-disable-line no-param-reassign

  if (room.saveTimeout) {
    clearTimeout(room.saveTimeout);
    room.saveTimeout = null; // eslint-disable-line no-param-reassign
  }

  room.awareness.destroy();
  room.doc.destroy();

  if (rooms.get(room.pageId) === room) {
    rooms.delete(room.pageId);
  }

  if (rooms.size === 0 && sweepInterval) {
    clearInterval(sweepInterval);
    sweepInterval = null;
  }
};

const untrackSocket = (socketId, pageId) => {
  const pageIds = socketPageIds.get(socketId);

  if (pageIds) {
    pageIds.delete(pageId);
  }
};

// Removes a socket from a room. The room is saved and freed when nobody is left.
const removeMember = async (room, socketId, { isLeave = true } = {}) => {
  const member = room.members.get(socketId);

  if (!member) {
    return;
  }

  room.members.delete(socketId);
  untrackSocket(socketId, room.pageId);

  if (isLeave) {
    sails.sockets.leave(socketId, getRoomName(room.pageId));
  }

  broadcastAwarenessRemoval(room, [...member.clientIds]);

  if (room.initSocketId === socketId) {
    // eslint-disable-next-line no-param-reassign
    room.initSocketId = null;

    if (isDocEmpty(room.doc) && room.members.size > 0) {
      // The client that was to build the document left without doing it: let another one do it
      sails.sockets.broadcast(getRoomName(room.pageId), Events.RESET, {
        pageId: room.pageId,
      });
    }
  }

  if (room.members.size === 0) {
    await flush(room);
    closeRoom(room);
  }
};

const handleDisconnect = (socketId) => {
  const pageIds = socketPageIds.get(socketId);
  socketPageIds.delete(socketId);

  if (!pageIds) {
    return;
  }

  pageIds.forEach((pageId) => {
    const room = rooms.get(pageId);

    if (room) {
      removeMember(room, socketId, {
        isLeave: false,
      }).catch((error) => sails.log.error(error));
    }
  });
};

const checkPermissions = async (pageId, userId) => {
  const page = await Page.qm.getOneById(pageId);
  const user = page && (await User.qm.getOneById(userId, { withDeactivated: false }));

  if (!page || !user) {
    return {
      canRead: false,
      canWrite: false,
    };
  }

  const { canRead, canWrite } = await sails.helpers.pages.getPermissions.with({
    page,
    user,
  });

  return {
    canRead,
    canWrite: canRead && canWrite,
  };
};

const refreshMember = async (room, socketId, member) => {
  const { canRead, canWrite } = await checkPermissions(room.pageId, member.userId);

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

/* Public API */

// `stateVector` (base64, optional) is the joining client's state vector: only the missing part of
// the document is returned then. `needsInit` is given to exactly one writer when the document has
// never been built: that client builds it from the markdown content and pushes it.
const join = async ({ pageId, req, userId, canWrite, stateVector }) => {
  const socketId = sails.sockets.getId(req);
  const room = await getRoom(pageId);

  sails.sockets.join(req, getRoomName(pageId));

  if (!socketPageIds.has(socketId)) {
    socketPageIds.set(socketId, new Set());
    req.socket.once('disconnect', () => handleDisconnect(socketId));
  }

  socketPageIds.get(socketId).add(pageId);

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

const getMember = (pageId, req) => {
  const room = rooms.get(pageId);
  const socketId = sails.sockets.getId(req);

  return {
    room,
    socketId,
    member: room && room.members.get(socketId),
  };
};

// Users without read access must not learn anything about the page: not even that they have not
// joined its room
const throwIfCannotRead = async (pageId, req) => {
  const userId = req.currentUser && req.currentUser.id;
  const { canRead } = userId ? await checkPermissions(pageId, userId) : { canRead: false };

  if (!canRead) {
    throw 'notFound';
  }
};

// Throws 'notFound' | 'notJoined' | 'notEnoughRights' | 'invalidUpdate'
const update = async ({ pageId, req, update: base64Update }) => {
  const { room, socketId, member } = getMember(pageId, req);

  if (!member) {
    await throwIfCannotRead(pageId, req);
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
    getRoomName(pageId),
    Events.UPDATE,
    {
      pageId,
      update: base64Update,
    },
    req,
  );

  scheduleSave(room);
};

const updateAwareness = async ({ pageId, req, update: base64Update }) => {
  const { member, room, socketId } = getMember(pageId, req);

  if (!member) {
    await throwIfCannotRead(pageId, req);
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
    getRoomName(pageId),
    Events.AWARENESS,
    {
      pageId,
      update: base64Update,
    },
    req,
  );
};

// Users lost read access to pages: their sockets leave the pages' rooms.
// lostPageIdsByUserId: { [userId]: pageId[] }
const removeReaders = async (lostPageIdsByUserId) => {
  // eslint-disable-next-line no-restricted-syntax
  for (const [userId, pageIds] of Object.entries(lostPageIdsByUserId)) {
    // eslint-disable-next-line no-restricted-syntax
    for (const pageId of pageIds) {
      const room = rooms.get(pageId);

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

const leave = async ({ pageId, req }) => {
  const { room, socketId } = getMember(pageId, req);

  if (room) {
    await removeMember(room, socketId);
  } else {
    sails.sockets.leave(req, getRoomName(pageId));
    untrackSocket(socketId, pageId);
  }
};

// Drops the in-memory documents (deleted pages, or a reset). Sockets are removed from the rooms;
// with `notify`, they are told to rejoin first.
const drop = async (pageIds, { notify = false } = {}) => {
  // eslint-disable-next-line no-restricted-syntax
  for (const pageId of pageIds) {
    resetCounters.set(pageId, (resetCounters.get(pageId) || 0) + 1);

    let room = rooms.get(pageId);

    if (!room && loadingRooms.has(pageId)) {
      // eslint-disable-next-line no-await-in-loop
      room = await loadingRooms.get(pageId).catch(() => null);
    }

    if (room) {
      closeRoom(room);

      room.members.forEach((_, socketId) => untrackSocket(socketId, pageId));
      room.members.clear();

      // eslint-disable-next-line no-await-in-loop
      await room.savePromise;
    }

    const roomName = getRoomName(pageId);

    if (notify) {
      sails.sockets.broadcast(roomName, Events.RESET, {
        pageId,
      });
    }

    sails.sockets.removeRoomMembersFromRooms(roomName, roomName);
  }
};

// The markdown content was replaced through the API: the document is rebuilt from it
const reset = async (pageId) => {
  await drop([pageId], {
    notify: true,
  });

  await writeState(pageId, null);
};

// Current state of a page's document (the in-memory one if open), or null
const getState = async (pageId) => {
  const room = rooms.get(pageId);

  if (room && !room.isClosed) {
    return Y.encodeStateAsUpdate(room.doc);
  }

  return loadState(pageId);
};

const copyState = async (fromPageId, toPageId) => {
  const state = await getState(fromPageId);

  if (state) {
    await writeState(toPageId, state);
  }
};

const isRangeCovered = (items, clock, length) =>
  items.some((item) => item.clock <= clock && item.clock + item.len >= clock + length);

// Whether `snapshot` (base64 Yjs snapshot of a client's document: state vector and delete set)
// includes everything the page's current document has: every struct and every deletion. The
// client's markdown snapshot of an older document must not replace the content of a newer one.
// Pages without an open room are compared with their stored state.
const isSnapshotCurrent = async (pageId, base64Snapshot) => {
  let clientSnapshot;

  try {
    clientSnapshot = Y.decodeSnapshot(decode(base64Snapshot));
  } catch (error) {
    return false;
  }

  const room = rooms.get(pageId);
  let doc = room && !room.isClosed ? room.doc : null;
  let isTemporary = false;

  if (!doc) {
    const state = await loadState(pageId);

    if (state) {
      doc = new Y.Doc({ gc: false });
      isTemporary = true;
      Y.applyUpdate(doc, new Uint8Array(state));
    }
  }

  if (!doc) {
    return true;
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

const flushAll = () => Promise.all([...rooms.values()].map((room) => flush(room)));

module.exports = {
  Events,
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
  flushAll,
  // for tests
  getRoom: (pageId) => rooms.get(pageId),
  sweep,
};
