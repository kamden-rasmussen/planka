/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import * as Y from 'yjs';
import {
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';

import socket from '../api/socket';

/*
 * Yjs provider over the Sails socket (server: api/controllers/page-collab, utils/page-collab).
 *
 * - join: POST /pages/:id/collab/join { stateVector } -> { state, stateVector, awareness,
 *   needsInit, canWrite }. The missing part of the server document is applied, then (writers)
 *   the part of the local document the server misses is pushed, so edits made while offline
 *   merge on reconnect.
 * - Local document updates are batched (BATCH_DELAY) and pushed with POST .../collab/update.
 * - Awareness (cursor, user) is pushed with POST .../collab/awareness.
 * - Socket events: pageDocUpdate, pageAwareness, pageDocReset (the document was replaced: the
 *   owner of the provider must start over with a new document).
 * - The socket rooms are lost on reconnect: the provider rejoins.
 */

const BATCH_DELAY = 50;

const ErrorCodes = {
  FORBIDDEN: 'E_FORBIDDEN',
  CONFLICT: 'E_CONFLICT',
  NOT_FOUND: 'E_NOT_FOUND',
};

const encode = (bytes) => {
  let binary = '';

  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return window.btoa(binary);
};

const decode = (base64) => Uint8Array.from(window.atob(base64), (char) => char.charCodeAt(0));

// An update without any change (empty struct and delete sets)
const isEmptyUpdate = (update) => update.length <= 2;

export default class PageCollabProvider {
  // getHeaders: () => headers of the socket requests (authorization)
  // onSynced({ needsInit, canWrite }): after each (re)join
  // onWriteDenied(): the server rejected an update (write access lost)
  // onReset(isUnavailable): the document was replaced, or (isUnavailable) access was lost
  constructor({ pageId, doc, awareness, getHeaders, onSynced, onWriteDenied, onReset }) {
    this.pageId = pageId;
    this.doc = doc;
    this.awareness = awareness;
    this.getHeaders = getHeaders;
    this.onSynced = onSynced;
    this.onWriteDenied = onWriteDenied;
    this.onReset = onReset;

    this.isJoined = false;
    this.isDestroyed = false;
    this.canWrite = false;
    this.pendingUpdates = [];
    this.batchTimeout = null;
    this.joinPromise = null;

    this.handleDocUpdate = this.handleDocUpdate.bind(this);
    this.handleAwarenessUpdate = this.handleAwarenessUpdate.bind(this);
    this.handleRemoteDocUpdate = this.handleRemoteDocUpdate.bind(this);
    this.handleRemoteAwareness = this.handleRemoteAwareness.bind(this);
    this.handleRemoteReset = this.handleRemoteReset.bind(this);
    this.handleReconnect = this.handleReconnect.bind(this);
    this.handleDisconnect = this.handleDisconnect.bind(this);
  }

  start() {
    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);

    socket.on('pageDocUpdate', this.handleRemoteDocUpdate);
    socket.on('pageAwareness', this.handleRemoteAwareness);
    socket.on('pageDocReset', this.handleRemoteReset);
    socket.on('reconnect', this.handleReconnect);
    socket.on('disconnect', this.handleDisconnect);

    return this.join();
  }

  destroy() {
    if (this.isDestroyed) {
      return;
    }

    this.isDestroyed = true;

    this.flush();
    clearTimeout(this.batchTimeout);

    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);

    socket.off('pageDocUpdate', this.handleRemoteDocUpdate);
    socket.off('pageAwareness', this.handleRemoteAwareness);
    socket.off('pageDocReset', this.handleRemoteReset);
    socket.off('reconnect', this.handleReconnect);
    socket.off('disconnect', this.handleDisconnect);

    if (this.isJoined) {
      this.isJoined = false;
      this.request('leave').catch(() => {});
    }
  }

  request(action, data) {
    return socket.post(`/pages/${this.pageId}/collab/${action}`, data, this.getHeaders());
  }

  join() {
    if (this.joinPromise) {
      return this.joinPromise;
    }

    this.isJoined = false;

    this.joinPromise = this.request('join', {
      stateVector: encode(Y.encodeStateVector(this.doc)),
    })
      .then(({ item }) => {
        if (this.isDestroyed) {
          return;
        }

        Y.applyUpdate(this.doc, decode(item.state), this);

        if (item.awareness) {
          applyAwarenessUpdate(this.awareness, decode(item.awareness), this);
        }

        this.isJoined = true;
        this.canWrite = item.canWrite;

        if (this.canWrite && !item.needsInit) {
          // Whatever was edited locally while disconnected
          const update = Y.encodeStateAsUpdate(this.doc, decode(item.stateVector));

          if (!isEmptyUpdate(update)) {
            this.pendingUpdates.push(update);
          }
        }

        this.scheduleFlush();
        this.pushAwareness();

        this.onSynced({
          needsInit: item.needsInit,
          canWrite: item.canWrite,
        });
      })
      .catch((error) => {
        if (!this.isDestroyed && error && error.code === ErrorCodes.NOT_FOUND) {
          this.onReset(true); // no access any more, or the page is gone
        }
      })
      .finally(() => {
        this.joinPromise = null;
      });

    return this.joinPromise;
  }

  handleDocUpdate(update, origin) {
    if (origin === this || !this.isJoined || !this.canWrite) {
      return;
    }

    this.pendingUpdates.push(update);
    this.scheduleFlush();
  }

  scheduleFlush() {
    if (this.batchTimeout === null) {
      this.batchTimeout = setTimeout(() => {
        this.batchTimeout = null;
        this.flush();
      }, BATCH_DELAY);
    }
  }

  flush() {
    if (this.pendingUpdates.length === 0 || !this.isJoined || !this.canWrite) {
      return;
    }

    const update = Y.mergeUpdates(this.pendingUpdates);
    this.pendingUpdates = [];

    this.request('update', {
      update: encode(update),
    }).catch((error) => {
      if (this.isDestroyed || !error) {
        return;
      }

      if (error.code === ErrorCodes.FORBIDDEN) {
        this.canWrite = false;
        this.onWriteDenied();
      } else if (error.code === ErrorCodes.CONFLICT) {
        // Not in the room any more (reset, reconnect): rejoining pushes what the server misses
        this.join();
      }
    });
  }

  pushAwareness() {
    if (!this.isJoined || !this.awareness.getLocalState()) {
      return;
    }

    this.request('awareness', {
      update: encode(encodeAwarenessUpdate(this.awareness, [this.doc.clientID])),
    }).catch(() => {});
  }

  handleAwarenessUpdate({ added, updated, removed }, origin) {
    if (origin !== 'local' || !this.isJoined) {
      return;
    }

    const clientIds = added.concat(updated, removed);

    this.request('awareness', {
      update: encode(encodeAwarenessUpdate(this.awareness, clientIds)),
    }).catch(() => {});
  }

  handleRemoteDocUpdate({ pageId, update }) {
    if (pageId === this.pageId && this.isJoined) {
      Y.applyUpdate(this.doc, decode(update), this);
    }
  }

  handleRemoteAwareness({ pageId, update }) {
    if (pageId === this.pageId && this.isJoined) {
      applyAwarenessUpdate(this.awareness, decode(update), this);
    }
  }

  handleRemoteReset({ pageId }) {
    if (pageId === this.pageId && !this.isDestroyed) {
      this.isJoined = false;
      this.onReset();
    }
  }

  handleDisconnect() {
    this.isJoined = false;

    // Covered by the state vector exchange of the rejoin
    this.pendingUpdates = [];

    // Other users' presence is unknown until the rejoin
    const clientIds = [...this.awareness.getStates().keys()].filter(
      (clientId) => clientId !== this.doc.clientID,
    );

    removeAwarenessStates(this.awareness, clientIds, this);
  }

  handleReconnect() {
    if (!this.isDestroyed) {
      this.join();
    }
  }
}
