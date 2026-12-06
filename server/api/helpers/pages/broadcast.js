/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Sends messages to the per-user rooms (`user:<id>`) of the given users and to the given
// `page:<rootId>` rooms. Sockets are collected into a temporary room first, so a socket that
// is in several of these rooms receives each message only once. The socket that made the
// request is excluded.

const { v4: uuid } = require('uuid');

const addRoomMembersToRoom = (sourceRoom, destRoom) =>
  new Promise((resolve) => {
    sails.sockets.addRoomMembersToRooms(sourceRoom, destRoom, () => resolve());
  });

module.exports = {
  inputs: {
    userIds: {
      type: 'ref',
      defaultsTo: [],
    },
    rootPageIds: {
      type: 'ref',
      defaultsTo: [],
    },
    messages: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const rooms = [
      ..._.uniq(inputs.userIds).map((userId) => `user:${userId}`),
      ..._.uniq(inputs.rootPageIds).map((rootPageId) => `page:${rootPageId}`),
    ];

    if (rooms.length === 0 || inputs.messages.length === 0) {
      return;
    }

    const tempRoom = uuid();

    // eslint-disable-next-line no-restricted-syntax
    for (const room of rooms) {
      // eslint-disable-next-line no-await-in-loop
      await addRoomMembersToRoom(room, tempRoom);
    }

    inputs.messages.forEach(({ event, data }) => {
      sails.sockets.broadcast(tempRoom, event, data, inputs.request);
    });

    sails.sockets.removeRoomMembersFromRooms(tempRoom, tempRoom);
  },
};
