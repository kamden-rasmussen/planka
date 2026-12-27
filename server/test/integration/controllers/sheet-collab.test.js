const { expect } = require('chai');
const socketIOClient = require('socket.io-client');
const Y = require('yjs');

const { createUser, createProject, createBoard, makeApi } = require('../../fixtures');
const sheetCollab = require('../../../utils/sheet-collab');

const encode = (buffer) => Buffer.from(buffer).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

// A Yjs update adding a column and a row with a cell to a sheet document
const makeRowUpdate = (doc, rowId, value) => {
  const before = Y.encodeStateVector(doc);

  doc.transact(() => {
    if (doc.getArray('columns').length === 0) {
      doc.getArray('columns').push(['c1']);

      const def = new Y.Map();
      def.set('name', 'Name');
      def.set('type', 'text');
      doc.getMap('columnDefs').set('c1', def);
    }

    doc.getArray('rows').push([rowId]);

    const cells = new Y.Map();
    cells.set('c1', value);
    doc.getMap('cells').set(rowId, cells);
  });

  return Y.encodeStateAsUpdate(doc, before);
};

const getRowIds = (state) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);

  return doc.getArray('rows').toArray();
};

const readStoredState = async (sheetId) => {
  const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM sheet WHERE id = $1', [
    sheetId,
  ]);

  return rows[0].yjs_state;
};

// Minimal sails.io client (virtual requests over socket.io), authenticated with an access token:
// post(url, data) -> { status, body }
const connect = (accessToken) =>
  new Promise((resolve, reject) => {
    const { port } = sails.hooks.http.server.address();

    const socket = socketIOClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      reconnection: false,
      query: {
        __sails_io_sdk_version: '1.2.1',
        __sails_io_sdk_platform: 'node',
        __sails_io_sdk_language: 'javascript',
      },
    });

    const request = (method, url, data) =>
      new Promise((resolveRequest) => {
        socket.emit(
          method,
          {
            method,
            data,
            url: `/api${url}`,
            headers: {
              authorization: `Bearer ${accessToken}`,
            },
          },
          (jwr) => resolveRequest({ status: jwr.statusCode, body: jwr.body }),
        );
      });

    const events = [];

    ['sheetDocUpdate', 'sheetAwareness', 'sheetDocReset', 'sheetUpdate'].forEach((event) => {
      socket.on(event, (data) => events.push({ event, data }));
    });

    const waitFor = (event, predicate = () => true, timeout = 2000) =>
      new Promise((resolveWait, rejectWait) => {
        const startedAt = Date.now();

        const check = () => {
          const found = events.find((item) => item.event === event && predicate(item.data));

          if (found) {
            resolveWait(found.data);
          } else if (Date.now() - startedAt > timeout) {
            rejectWait(new Error(`Timed out waiting for ${event}`));
          } else {
            setTimeout(check, 10);
          }
        };

        check();
      });

    socket.on('connect', () =>
      resolve({
        socket,
        events,
        waitFor,
        post: (url, data) => request('post', url, data),
        disconnect: () => socket.disconnect(),
      }),
    );

    socket.on('connect_error', reject);
  });

describe('Sheet collab (controllers)', () => {
  const users = {};
  const api = {};
  const accessTokens = {};
  let project;
  const clients = [];

  const createSheet = async (values = {}) => {
    const response = await api.manager.post(`/projects/${project.id}/sheets`, {
      position: 65536,
      name: 'Sheet',
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const share = async (sheet, as, role) => {
    const response = await api.manager.post(`/sheets/${sheet.id}/permissions`, {
      userId: users[as].id,
      canRead: true,
      canWrite: role === 'editor',
      canDelete: false,
      isAdmin: false,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const connectAs = async (as) => {
    const client = await connect(accessTokens[as]);
    clients.push(client);

    return client;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'editor', 'viewer', 'stranger']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ name: `sc-${key}` });

      users[key] = user;
      api[key] = makeApi(accessToken);
      accessTokens[key] = accessToken;
    }

    project = await createProject(users.manager, { name: 'Sheet collab project' });

    await createBoard(project, users.manager);
  });

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect());

    // Let the server handle the disconnects (save and free the documents)
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  });

  it('requires a socket', async () => {
    const sheet = await createSheet({ name: 'HTTP' });
    const response = await api.manager.post(`/sheets/${sheet.id}/collab/join`);

    expect(response.status).to.equal(400);
  });

  it('joins a sheet that was never edited, and builds the document', async () => {
    const sheet = await createSheet({ name: 'Join' });
    const manager = await connectAs('manager');

    const response = await manager.post(`/sheets/${sheet.id}/collab/join`);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(response.body.item).to.include({
      needsInit: true,
      canWrite: true,
      awareness: null,
    });

    // The binary state is never exposed
    const showResponse = await api.manager.get(`/sheets/${sheet.id}`);
    expect(showResponse.body.item).to.not.have.any.keys('yjsState', 'yjs_state', 'data');
  });

  it('answers 404 to users without read access, on every endpoint', async () => {
    const sheet = await createSheet({ name: 'Private' });
    const stranger = await connectAs('stranger');

    // eslint-disable-next-line no-restricted-syntax
    for (const [action, data] of [
      ['join', {}],
      ['update', { update: encode(Y.encodeStateAsUpdate(new Y.Doc())) }],
      ['awareness', { update: 'AA==' }],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const response = await stranger.post(`/sheets/${sheet.id}/collab/${action}`, data);

      expect(response.status, action).to.equal(404);
    }
  });

  it('answers 404 for a missing sheet before anything else', async () => {
    const manager = await connectAs('manager');

    const response = await manager.post('/sheets/1/collab/update', { update: 'AA==' });

    expect(response.status).to.equal(404);
  });

  it('answers 404 before 409: without read access, not joined is not revealed', async () => {
    const sheet = await createSheet({ name: 'Order' });
    await share(sheet, 'viewer', 'viewer');

    const stranger = await connectAs('stranger');
    const viewer = await connectAs('viewer');
    const editor = await connectAs('manager');

    const strangerResponse = await stranger.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(new Y.Doc(), 'r1', 'x')),
    });
    expect(strangerResponse.status).to.equal(404);

    // A reader who has not joined gets 409, a writer who has not joined too
    const notJoinedResponse = await editor.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(new Y.Doc(), 'r1', 'x')),
    });
    expect(notJoinedResponse.status).to.equal(409);

    // A reader who joined may not write: 403
    await viewer.post(`/sheets/${sheet.id}/collab/join`);

    const viewerResponse = await viewer.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(new Y.Doc(), 'r1', 'x')),
    });
    expect(viewerResponse.status).to.equal(403);
  });

  it('gives the needsInit lock to exactly one writer', async () => {
    const sheet = await createSheet({ name: 'Lock' });
    await share(sheet, 'editor', 'editor');
    await share(sheet, 'viewer', 'viewer');

    const [manager, editor, viewer] = await Promise.all([
      connectAs('manager'),
      connectAs('editor'),
      connectAs('viewer'),
    ]);

    const responses = await Promise.all(
      [manager, editor, viewer].map((client) => client.post(`/sheets/${sheet.id}/collab/join`)),
    );

    responses.forEach((response) => expect(response.status).to.equal(200));

    const needsInits = responses.map((response) => response.body.item.needsInit);
    expect(needsInits.filter(Boolean)).to.have.lengthOf(1);
    expect(needsInits[2]).to.equal(false); // never a viewer
    expect(responses[2].body.item.canWrite).to.equal(false);

    // The holder leaves without building the document: the others are told to rejoin
    const holder = needsInits[0] ? manager : editor;
    const other = needsInits[0] ? editor : manager;

    await holder.post(`/sheets/${sheet.id}/collab/leave`);
    await other.waitFor('sheetDocReset', (data) => data.sheetId === sheet.id);

    const rejoinResponse = await other.post(`/sheets/${sheet.id}/collab/join`);
    expect(rejoinResponse.body.item.needsInit).to.equal(true);
  });

  it('relays updates to the other sockets and persists them', async () => {
    const sheet = await createSheet({ name: 'Relay' });
    await share(sheet, 'editor', 'editor');
    await share(sheet, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const editor = await connectAs('editor');
    const viewer = await connectAs('viewer');

    await manager.post(`/sheets/${sheet.id}/collab/join`);
    await editor.post(`/sheets/${sheet.id}/collab/join`);
    await viewer.post(`/sheets/${sheet.id}/collab/join`);

    const doc = new Y.Doc();
    const update = encode(makeRowUpdate(doc, 'r1', 'Hello'));

    const response = await manager.post(`/sheets/${sheet.id}/collab/update`, { update });
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    const received = await editor.waitFor('sheetDocUpdate', (data) => data.sheetId === sheet.id);
    expect(received.update).to.equal(update);
    await viewer.waitFor('sheetDocUpdate', (data) => data.sheetId === sheet.id);

    // Not echoed to the sender
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(manager.events.filter(({ event }) => event === 'sheetDocUpdate')).to.have.lengthOf(0);

    // Viewers cannot write
    const denied = await viewer.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(new Y.Doc(), 'r2', 'Nope')),
    });
    expect(denied.status).to.equal(403);

    // Saved when the last socket leaves
    await Promise.all(
      [manager, editor, viewer].map((client) => client.post(`/sheets/${sheet.id}/collab/leave`)),
    );

    expect(sheetCollab.getRoom(sheet.id)).to.equal(undefined);
    expect(getRowIds(new Uint8Array(await readStoredState(sheet.id)))).to.deep.equal(['r1']);

    // And loaded again on the next join
    const rejoinResponse = await manager.post(`/sheets/${sheet.id}/collab/join`);
    expect(rejoinResponse.body.item.needsInit).to.equal(false);
    expect(getRowIds(decode(rejoinResponse.body.item.state))).to.deep.equal(['r1']);
  });

  it('rejects an invalid update', async () => {
    const sheet = await createSheet({ name: 'Invalid' });
    const manager = await connectAs('manager');

    await manager.post(`/sheets/${sheet.id}/collab/join`);

    const response = await manager.post(`/sheets/${sheet.id}/collab/update`, {
      update: 'not a yjs update',
    });

    expect(response.status).to.equal(422);
  });

  it('relays awareness and removes it when a socket leaves', async () => {
    const sheet = await createSheet({ name: 'Awareness' });
    await share(sheet, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const viewer = await connectAs('viewer');

    await manager.post(`/sheets/${sheet.id}/collab/join`);
    await viewer.post(`/sheets/${sheet.id}/collab/join`);

    const awarenessDoc = new Y.Doc();
    const awareness = new (require('y-protocols/awareness').Awareness)(awarenessDoc); // eslint-disable-line global-require
    awareness.setLocalState({ user: { name: 'm' }, cell: { rowId: 'r1', colId: 'c1' } });

    const update = encode(
      require('y-protocols/awareness').encodeAwarenessUpdate(awareness, [awarenessDoc.clientID]), // eslint-disable-line global-require
    );

    const response = await manager.post(`/sheets/${sheet.id}/collab/awareness`, { update });
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    const received = await viewer.waitFor('sheetAwareness', (data) => data.sheetId === sheet.id);
    expect(received.update).to.equal(update);

    // A late joiner gets the awareness of the others
    const lateViewer = await connectAs('viewer');
    const joinResponse = await lateViewer.post(`/sheets/${sheet.id}/collab/join`);
    expect(joinResponse.body.item.awareness).to.not.equal(null);

    // Leaving removes it, and tells the others
    await manager.post(`/sheets/${sheet.id}/collab/leave`);
    await viewer.waitFor(
      'sheetAwareness',
      (data) => data.sheetId === sheet.id && data.update !== update,
    );
  });

  it('removes a user who lost read access from the room', async () => {
    const sheet = await createSheet({ name: 'Revoked' });
    const permission = await share(sheet, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const viewer = await connectAs('viewer');

    await manager.post(`/sheets/${sheet.id}/collab/join`);
    await viewer.post(`/sheets/${sheet.id}/collab/join`);

    const response = await api.manager.delete(`/sheet-permissions/${permission.id}`);
    expect(response.status).to.equal(200);

    await manager.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(new Y.Doc(), 'r1', 'secret')),
    });

    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });

    expect(viewer.events.filter(({ event }) => event === 'sheetDocUpdate')).to.have.lengthOf(0);

    const rejoin = await viewer.post(`/sheets/${sheet.id}/collab/join`);
    expect(rejoin.status).to.equal(404);
  });

  it('resets a client that rejoins with a replaced document', async () => {
    const sheet = await createSheet({ name: 'Asleep' });
    const sleeper = await connectAs('manager');
    const doc = new Y.Doc();

    await sleeper.post(`/sheets/${sheet.id}/collab/join`);
    await sleeper.post(`/sheets/${sheet.id}/collab/update`, {
      update: encode(makeRowUpdate(doc, 'r1', 'Old')),
    });
    await sheetCollab.reset(sheet.id);

    const client = await connectAs('manager');
    const response = await client.post(`/sheets/${sheet.id}/collab/join`, {
      stateVector: encode(Y.encodeStateVector(doc)),
    });

    expect(response.status).to.equal(409);
    await client.waitFor('sheetDocReset', (data) => data.sheetId === sheet.id);
    expect(
      await sheetCollab.isSnapshotCurrent(sheet.id, encode(Y.encodeSnapshot(Y.snapshot(doc)))),
    ).to.equal(false);
  });

  it('tells the clients to rejoin when the data is replaced through the API', async () => {
    const sheet = await createSheet({ name: 'Reset' });
    const manager = await connectAs('manager');

    await manager.post(`/sheets/${sheet.id}/collab/join`);

    const response = await api.manager.patch(`/sheets/${sheet.id}`, {
      data: {
        columns: [{ id: 'c1', name: 'A', type: 'text' }],
        rows: [{ id: 'r1', cells: { c1: 'x' } }],
      },
    });
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    await manager.waitFor('sheetDocReset', (data) => data.sheetId === sheet.id);

    const rejoin = await manager.post(`/sheets/${sheet.id}/collab/join`);
    expect(rejoin.body.item.needsInit).to.equal(true);

    // The first join got the empty sheet; this one, the replaced data
    await manager.waitFor(
      'sheetUpdate',
      ({ item }) => !!item.data && item.data.rows.some((row) => row.id === 'r1'),
    );
  });
});
