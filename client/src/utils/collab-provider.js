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
 * Yjs provider over the Sails socket (server: utils/collab, api/controllers/<type>-collab), generic
 * over the object type: `new CollabProvider({ type: 'page' | 'sheet', id, ... })`.
 *
 * - join: POST /<type>s/:id/collab/join (override with `endpoint`) { stateVector } -> { state, stateVector, awareness,
 *   needsInit, canWrite }. The missing part of the server document is applied, then (writers)
 *   the part of the local document the server misses is pushed, so edits made while offline
 *   merge on reconnect.
 * - Local document updates are batched (BATCH_DELAY) and pushed with POST .../collab/update.
 * - Awareness (cursor, user) is pushed with POST .../collab/awareness.
 * - Socket events: <type>DocUpdate, <type>Awareness, <type>DocReset (override with `events`; the
 *   payloads carry the id as `<type>Id`, override with `idKey`) (the document was replaced: the
 *   owner of the provider must start over with a new document).
 * - The socket rooms are lost on reconnect: the provider rejoins. A rejoin is also forced when the
 *   browser comes back online and when a request is not answered in time or fails, because a
 *   connection that dropped silently is only noticed by the socket after a long ping timeout.
 *   Every rejoin pushes what the server misses (state vector diff), which covers all updates that
 *   were not acknowledged, were made offline, or were dropped with a failed request.
 */

const BATCH_DELAY = 50;
const REQUEST_TIMEOUT = 8000;
const RETRY_DELAY = 1000;
const MAX_RETRY_DELAY = 8000;

const ErrorCodes = {
  FORBIDDEN: 'E_FORBIDDEN',
  CONFLICT: 'E_CONFLICT',
  NOT_FOUND: 'E_NOT_FOUND',
  TIMEOUT: 'E_TIMEOUT',
};

// What a closed provider may have failed to send (its whole document), by (type, id): the next provider
// of the object starts from it, so that an edit is never lost with a remounted editor. The join
// pushes whatever of it the server misses.
const unsentStates = new Map();

// Providers being closed (their updates in flight, then leave), by (type, id): the next provider of the
// object waits for it, or its join could be undone by the leave of the previous one
const closings = new Map();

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

export default class CollabProvider {
  // type: object type ('page', 'sheet'); id: the object's id
  // endpoint (optional): request path prefix, default `/${type}s/${id}/collab`
  // events (optional): { update, awareness, reset } socket event names
  // idKey (optional): key carrying the id in event payloads, default `${type}Id`
  // getHeaders: () => headers of the socket requests (authorization)
  // onSynced({ needsInit, canWrite }): after each (re)join
  // onWriteDenied(): the server rejected an update (write access lost)
  // onReset(isUnavailable): the document was replaced, or (isUnavailable) access was lost
  constructor({
    type,
    id,
    endpoint,
    events,
    idKey,
    doc,
    awareness,
    getHeaders,
    onSynced,
    onWriteDenied,
    onReset,
  }) {
    this.type = type;
    this.id = id;
    this.key = `${type}:${id}`;
    this.endpoint = endpoint || `/${type}s/${id}/collab`;
    this.idKey = idKey || `${type}Id`;
    this.events = {
      update: `${type}DocUpdate`,
      awareness: `${type}Awareness`,
      reset: `${type}DocReset`,
      ...events,
    };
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
    this.inflightUpdates = new Set();
    // The server may miss local changes: a request failed or the connection was lost
    this.isDirty = false;
    // Local changes the server has not acknowledged
    this.isModified = false;
    // Joined at least once: before that there is nothing a user could have changed
    this.hasJoined = false;
    // The document was replaced or is gone: what was not sent is obsolete
    this.isDiscarded = false;
    this.isReady = false;
    this.batchTimeout = null;
    this.joinPromise = null;
    this.joinId = 0;
    this.needsRejoin = false;
    this.retryDelay = RETRY_DELAY;
    this.retryTimeout = null;

    this.handleDocUpdate = this.handleDocUpdate.bind(this);
    this.handleAwarenessUpdate = this.handleAwarenessUpdate.bind(this);
    this.handleRemoteDocUpdate = this.handleRemoteDocUpdate.bind(this);
    this.handleRemoteAwareness = this.handleRemoteAwareness.bind(this);
    this.handleRemoteReset = this.handleRemoteReset.bind(this);
    this.handleReconnect = this.handleReconnect.bind(this);
    this.handleDisconnect = this.handleDisconnect.bind(this);
    this.handleConnect = this.handleConnect.bind(this);
    this.handleOnline = this.handleOnline.bind(this);
  }

  start() {
    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);

    socket.on(this.events.update, this.handleRemoteDocUpdate);
    socket.on(this.events.awareness, this.handleRemoteAwareness);
    socket.on(this.events.reset, this.handleRemoteReset);
    socket.on('reconnect', this.handleReconnect);
    socket.on('connect', this.handleConnect);
    socket.on('disconnect', this.handleDisconnect);
    window.addEventListener('online', this.handleOnline);

    return (closings.get(this.key) || Promise.resolve()).then(() => {
      if (this.isDestroyed) {
        return undefined;
      }

      const unsentState = unsentStates.get(this.key);
      unsentStates.delete(this.key);

      if (unsentState) {
        Y.applyUpdate(this.doc, unsentState.update, this);
        this.isModified = unsentState.isModified;
      }

      this.isReady = true;

      return this.join();
    });
  }

  // True when the server has everything of the local document (nothing pending, in flight or lost)
  isSettled() {
    return (
      this.isJoined &&
      !this.isDirty &&
      this.pendingUpdates.length === 0 &&
      this.batchTimeout === null &&
      this.inflightUpdates.size === 0
    );
  }

  // True while the server does not have (all of) the local changes. False for a provider that only
  // received, also while disconnected.
  hasUnsentChanges() {
    this.checkUnsentChanges();
    return this.isModified;
  }

  checkUnsentChanges() {
    // Without write access nothing is sent: what was changed before stays unsent
    if (this.canWrite && this.isSettled()) {
      this.isModified = false;
    }
  }

  // Sends what is pending, waits for it to be acknowledged and only then leaves (a leave sent
  // before would make the server refuse the updates). Resolves to true when the server has
  // everything of the local document; otherwise the document is kept for the next provider.
  destroy() {
    if (this.isDestroyed) {
      return Promise.resolve(false);
    }

    this.isDestroyed = true;

    const hadPending = this.pendingUpdates.length > 0 || this.batchTimeout !== null;

    clearTimeout(this.batchTimeout);
    this.batchTimeout = null;
    clearTimeout(this.retryTimeout);

    this.flush();

    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);

    socket.off(this.events.update, this.handleRemoteDocUpdate);
    socket.off(this.events.awareness, this.handleRemoteAwareness);
    socket.off(this.events.reset, this.handleRemoteReset);
    socket.off('reconnect', this.handleReconnect);
    socket.off('connect', this.handleConnect);
    socket.off('disconnect', this.handleDisconnect);
    window.removeEventListener('online', this.handleOnline);

    let unsentState = null;

    if (
      !this.isDiscarded &&
      (hadPending || this.isDirty || !this.isJoined || this.inflightUpdates.size > 0)
    ) {
      unsentState = { update: Y.encodeStateAsUpdate(this.doc), isModified: this.isModified };
      unsentStates.set(this.key, unsentState);
    }

    const closing = Promise.allSettled([...this.inflightUpdates])
      .then(() => {
        const isAcknowledged = this.isJoined && !this.isDirty && this.pendingUpdates.length === 0;

        if (isAcknowledged && unsentState && unsentStates.get(this.key) === unsentState) {
          unsentStates.delete(this.key);
        }

        if (this.isJoined) {
          this.isJoined = false;

          return this.request('leave')
            .catch(() => {})
            .then(() => isAcknowledged);
        }

        return isAcknowledged;
      })
      .finally(() => {
        if (closings.get(this.key) === closing) {
          closings.delete(this.key);
        }
      });

    closings.set(this.key, closing);

    return closing;
  }

  // Rejects with { code: E_TIMEOUT } when unanswered (a dead connection never answers)
  request(action, data, timeout = REQUEST_TIMEOUT) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject({ code: ErrorCodes.TIMEOUT }), timeout); // eslint-disable-line prefer-promise-reject-errors

      socket
        .post(`${this.endpoint}/${action}`, data, this.getHeaders())
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    });
  }

  // `isForced`: join again even if a join is in flight (its answer may never come)
  join(isForced = false) {
    if (this.joinPromise && !isForced) {
      return this.joinPromise;
    }

    this.joinId += 1;
    const { joinId } = this;

    this.isJoined = false;
    this.needsRejoin = false;
    clearTimeout(this.retryTimeout);

    const promise = this.request('join', {
      stateVector: encode(Y.encodeStateVector(this.doc)),
    })
      .then(({ item }) => {
        if (this.isDestroyed || joinId !== this.joinId) {
          return;
        }

        this.retryDelay = RETRY_DELAY;

        Y.applyUpdate(this.doc, decode(item.state), this);

        if (item.awareness) {
          applyAwarenessUpdate(this.awareness, decode(item.awareness), this);
        }

        this.isJoined = true;
        this.hasJoined = true;
        this.canWrite = item.canWrite;

        if (this.canWrite && !item.needsInit) {
          // Whatever the server misses: edited while disconnected, or sent but not acknowledged
          const update = Y.encodeStateAsUpdate(this.doc, decode(item.stateVector));

          if (!isEmptyUpdate(update)) {
            this.pendingUpdates.push(update);
          } else {
            this.isDirty = false;
            this.isModified = false;
          }
        } else {
          this.isDirty = false;
        }

        this.scheduleFlush();
        this.pushAwareness();

        this.onSynced({
          needsInit: item.needsInit,
          canWrite: item.canWrite,
        });
      })
      .catch((error) => {
        if (this.isDestroyed || joinId !== this.joinId) {
          return;
        }

        if (error && error.code === ErrorCodes.NOT_FOUND) {
          this.isDiscarded = true;
          this.onReset(true); // no access any more, or the page is gone
        } else {
          this.scheduleRetry();
        }
      })
      .finally(() => {
        if (this.joinPromise === promise) {
          this.joinPromise = null;
        }
      });

    this.joinPromise = promise;

    return promise;
  }

  // Forced rejoin; while the socket is down it waits for the connection instead (requests made
  // meanwhile would only pile up in the socket's queue)
  rejoin() {
    if (this.isDestroyed) {
      return;
    }

    if (!this.isReady) {
      return;
    }

    if (socket.isConnected()) {
      this.join(true);
    } else {
      this.isJoined = false;
      this.needsRejoin = true;
    }
  }

  scheduleRetry() {
    clearTimeout(this.retryTimeout);

    this.retryTimeout = setTimeout(() => {
      this.rejoin();
    }, this.retryDelay);

    this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_DELAY);
  }

  handleDocUpdate(update, origin) {
    if (origin !== this && this.hasJoined) {
      this.isModified = true;
    }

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

    const { joinId } = this;

    const promise = this.request('update', {
      update: encode(update),
    })
      .then(() => {
        if (joinId === this.joinId && this.pendingUpdates.length === 0) {
          this.isDirty = false;
        }
      })
      .catch((error) => {
        this.isDirty = true;

        if (this.isDestroyed || joinId !== this.joinId) {
          return; // a rejoin has been started since: it pushes what the server misses
        }

        if (error && error.code === ErrorCodes.FORBIDDEN) {
          this.canWrite = false;
          this.onWriteDenied();
        } else if (error && error.code === ErrorCodes.NOT_FOUND) {
          this.isDiscarded = true;
          this.onReset(true);
        } else {
          // Not joined any more (409), unanswered or failed: the update may be lost. Rejoining
          // pushes everything the server misses.
          this.rejoin();
        }
      })
      .finally(() => {
        this.inflightUpdates.delete(promise);
        this.checkUnsentChanges();
      });

    this.inflightUpdates.add(promise);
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

  handleRemoteDocUpdate(payload) {
    if (payload[this.idKey] === this.id && this.isJoined) {
      Y.applyUpdate(this.doc, decode(payload.update), this);
    }
  }

  handleRemoteAwareness(payload) {
    if (payload[this.idKey] === this.id && this.isJoined) {
      applyAwarenessUpdate(this.awareness, decode(payload.update), this);
    }
  }

  handleRemoteReset(payload) {
    if (payload[this.idKey] === this.id && !this.isDestroyed) {
      this.isJoined = false;
      this.isDiscarded = true;
      this.onReset();
    }
  }

  handleDisconnect() {
    this.isJoined = false;
    this.needsRejoin = true;

    // The answer of a join in flight, if any, is lost with the connection
    this.joinId += 1;
    this.joinPromise = null;

    // Covered by the state vector exchange of the rejoin
    this.pendingUpdates = [];
    this.isDirty = true;

    // Other users' presence is unknown until the rejoin
    const clientIds = [...this.awareness.getStates().keys()].filter(
      (clientId) => clientId !== this.doc.clientID,
    );

    removeAwarenessStates(this.awareness, clientIds, this);
  }

  handleConnect() {
    if (this.needsRejoin) {
      this.rejoin();
    }
  }

  handleReconnect() {
    this.handleConnect();
  }

  handleOnline() {
    // The connection may have dropped silently while offline
    this.rejoin();
  }
}
