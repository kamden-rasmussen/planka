const { expect } = require('chai');
const socketIOClient = require('socket.io-client');
const Y = require('yjs');

const { createUser, createProject, makeApi } = require('../../fixtures');
const pageCollab = require('../../../utils/page-collab');

const encode = (buffer) => Buffer.from(buffer).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

const FRAGMENT_NAME = 'prosemirror';

// A Yjs update adding a paragraph with the given text to a document
const makeParagraphUpdate = (doc, text) => {
  const before = Y.encodeStateVector(doc);
  const paragraph = new Y.XmlElement('paragraph');
  paragraph.insert(0, [new Y.XmlText(text)]);
  doc.getXmlFragment(FRAGMENT_NAME).push([paragraph]);

  return Y.encodeStateAsUpdate(doc, before);
};

const getText = (state) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);

  return doc.getXmlFragment(FRAGMENT_NAME).toString();
};

const readStoredState = async (pageId) => {
  const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM page WHERE id = $1', [
    pageId,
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

    ['pageDocUpdate', 'pageAwareness', 'pageDocReset', 'pageUpdate'].forEach((event) => {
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

describe('Page collab (controllers)', () => {
  const users = {};
  const api = {};
  const accessTokens = {};
  let project;
  const clients = [];

  const createPage = async (values) => {
    const response = await api.manager.post(`/projects/${project.id}/pages`, {
      position: 65536,
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const share = async (page, as, role) => {
    const response = await api.manager.post(`/pages/${page.id}/permissions`, {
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
      const { user, accessToken } = await createUser({ name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
      accessTokens[key] = accessToken;
    }

    project = await createProject(users.manager, { name: 'Collab project' });
  });

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect());

    // Let the server handle the disconnects (save and free the documents)
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  });

  it('requires a socket', async () => {
    const page = await createPage({ name: 'HTTP' });
    const response = await api.manager.post(`/pages/${page.id}/collab/join`);

    expect(response.status).to.equal(400);
  });

  it('joins and gets the state', async () => {
    const page = await createPage({ name: 'Join', content: '# Hello' });
    const manager = await connectAs('manager');

    const response = await manager.post(`/pages/${page.id}/collab/join`);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(response.body.item).to.include({
      needsInit: true,
      canWrite: true,
      awareness: null,
    });
    expect(getText(decode(response.body.item.state))).to.equal('');

    // Pages never expose the binary state
    const showResponse = await api.manager.get(`/pages/${page.id}`);
    expect(showResponse.body.item).to.not.have.any.keys('yjsState', 'yjs_state');
  });

  it('answers 404 to users without read access', async () => {
    const page = await createPage({ name: 'Private' });
    const stranger = await connectAs('stranger');

    const response = await stranger.post(`/pages/${page.id}/collab/join`);

    expect(response.status).to.equal(404);
  });

  it('gives the needsInit lock to exactly one writer', async () => {
    const page = await createPage({ name: 'Lock', content: 'Text' });
    await share(page, 'editor', 'editor');
    await share(page, 'viewer', 'viewer');

    const [manager, editor, viewer] = await Promise.all([
      connectAs('manager'),
      connectAs('editor'),
      connectAs('viewer'),
    ]);

    const responses = await Promise.all(
      [manager, editor, viewer].map((client) => client.post(`/pages/${page.id}/collab/join`)),
    );

    responses.forEach((response) => expect(response.status).to.equal(200));

    const needsInits = responses.map((response) => response.body.item.needsInit);
    expect(needsInits.filter(Boolean)).to.have.lengthOf(1);
    expect(needsInits[2]).to.equal(false); // never a viewer
    expect(responses[2].body.item.canWrite).to.equal(false);

    // The holder leaves without building the document: the others are told to rejoin
    const holder = needsInits[0] ? manager : editor;
    const other = needsInits[0] ? editor : manager;

    await holder.post(`/pages/${page.id}/collab/leave`);
    await other.waitFor('pageDocReset', (data) => data.pageId === page.id);

    const rejoinResponse = await other.post(`/pages/${page.id}/collab/join`);
    expect(rejoinResponse.body.item.needsInit).to.equal(true);
  });

  it('relays updates to the other sockets and persists them', async () => {
    const page = await createPage({ name: 'Relay' });
    await share(page, 'editor', 'editor');
    await share(page, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const editor = await connectAs('editor');
    const viewer = await connectAs('viewer');

    await manager.post(`/pages/${page.id}/collab/join`);
    await editor.post(`/pages/${page.id}/collab/join`);
    await viewer.post(`/pages/${page.id}/collab/join`);

    const doc = new Y.Doc();
    const update = encode(makeParagraphUpdate(doc, 'Hello'));

    const response = await manager.post(`/pages/${page.id}/collab/update`, { update });
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    const received = await editor.waitFor('pageDocUpdate', (data) => data.pageId === page.id);
    expect(received.update).to.equal(update);
    await viewer.waitFor('pageDocUpdate', (data) => data.pageId === page.id);

    // Not echoed to the sender
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(manager.events.filter(({ event }) => event === 'pageDocUpdate')).to.have.lengthOf(0);

    // A late joiner with part of the document only gets what it misses
    const editorDoc = new Y.Doc();
    Y.applyUpdate(editorDoc, decode(received.update));
    const lateResponse = await editor.post(`/pages/${page.id}/collab/join`, {
      stateVector: encode(Y.encodeStateVector(editorDoc)),
    });
    expect(lateResponse.body.item.needsInit).to.equal(false);
    expect(decode(lateResponse.body.item.state).length).to.be.below(
      Y.encodeStateAsUpdate(doc).length,
    );

    // Saved when the last socket leaves
    await Promise.all(
      [manager, editor, viewer].map((client) => client.post(`/pages/${page.id}/collab/leave`)),
    );

    expect(pageCollab.getRoom(page.id)).to.equal(undefined);
    expect(getText(new Uint8Array(await readStoredState(page.id)))).to.equal(
      '<paragraph>Hello</paragraph>',
    );

    // And loaded again on the next join
    const rejoinResponse = await manager.post(`/pages/${page.id}/collab/join`);
    expect(rejoinResponse.body.item.needsInit).to.equal(false);
    expect(getText(decode(rejoinResponse.body.item.state))).to.equal(
      '<paragraph>Hello</paragraph>',
    );
  });

  it('saves the document on disconnect', async () => {
    const page = await createPage({ name: 'Disconnect' });
    const manager = await connectAs('manager');

    await manager.post(`/pages/${page.id}/collab/join`);
    await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Bye')),
    });

    manager.disconnect();

    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });

    expect(pageCollab.getRoom(page.id)).to.equal(undefined);
    expect(getText(new Uint8Array(await readStoredState(page.id)))).to.equal(
      '<paragraph>Bye</paragraph>',
    );
  });

  it('relays awareness and removes it when a socket leaves', async () => {
    const page = await createPage({ name: 'Awareness' });
    await share(page, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const viewer = await connectAs('viewer');

    await manager.post(`/pages/${page.id}/collab/join`);
    await viewer.post(`/pages/${page.id}/collab/join`);

    // eslint-disable-next-line global-require
    const awarenessProtocol = require('y-protocols/awareness');
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    awareness.setLocalStateField('user', { name: 'viewer' });

    const update = encode(awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID]));
    awareness.destroy();

    // Viewers may share their presence
    const response = await viewer.post(`/pages/${page.id}/collab/awareness`, { update });
    expect(response.status).to.equal(200);

    await manager.waitFor('pageAwareness', (data) => data.update === update);

    // A new joiner gets the presence of the others
    const editorJoin = await manager.post(`/pages/${page.id}/collab/join`);
    expect(editorJoin.body.item.awareness).to.be.a('string');

    await viewer.post(`/pages/${page.id}/collab/leave`);
    const removal = await manager.waitFor(
      'pageAwareness',
      (data) => data.pageId === page.id && data.update !== update,
    );

    const managerDoc = new Y.Doc();
    const managerAwareness = new awarenessProtocol.Awareness(managerDoc);
    awarenessProtocol.applyAwarenessUpdate(managerAwareness, decode(update), 'test');
    awarenessProtocol.applyAwarenessUpdate(managerAwareness, decode(removal.update), 'test');
    expect(managerAwareness.getStates().has(doc.clientID)).to.equal(false);
    managerAwareness.destroy();
  });

  it("rejects a viewer's update with 403", async () => {
    const page = await createPage({ name: 'Viewer' });
    await share(page, 'viewer', 'viewer');

    const viewer = await connectAs('viewer');
    const joinResponse = await viewer.post(`/pages/${page.id}/collab/join`);

    expect(joinResponse.body.item).to.include({
      needsInit: false,
      canWrite: false,
    });

    const response = await viewer.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Nope')),
    });

    expect(response.status).to.equal(403);
    expect(pageCollab.getRoom(page.id).doc.store.clients.size).to.equal(0);
  });

  it('rejects updates of a socket that has not joined with 409', async () => {
    const page = await createPage({ name: 'Not joined' });
    const manager = await connectAs('manager');

    const response = await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Nope')),
    });

    expect(response.status).to.equal(409);
  });

  it('answers 404, not 409, to unjoined users without read access', async () => {
    const page = await createPage({ name: 'Not joined stranger' });
    const stranger = await connectAs('stranger');
    const update = encode(makeParagraphUpdate(new Y.Doc(), 'Nope'));

    const updateResponse = await stranger.post(`/pages/${page.id}/collab/update`, { update });
    expect(updateResponse.status).to.equal(404);

    const awarenessResponse = await stranger.post(`/pages/${page.id}/collab/awareness`, {
      update,
    });
    expect(awarenessResponse.status).to.equal(404);
  });

  describe('markdown snapshots', () => {
    const snapshotOf = (doc) => encode(Y.encodeSnapshot(Y.snapshot(doc)));

    const patchSnapshot = (page, content, doc) =>
      api.manager.patch(`/pages/${page.id}`, {
        content,
        fromCollab: true,
        docSnapshot: snapshotOf(doc),
      });

    it('rejects snapshots of a document older than the server one', async () => {
      const page = await createPage({ name: 'Stale', content: 'initial' });
      const manager = await connectAs('manager');
      await manager.post(`/pages/${page.id}/collab/join`);

      const docA = new Y.Doc();
      const updateA = makeParagraphUpdate(docA, 'A');
      await manager.post(`/pages/${page.id}/collab/update`, { update: encode(updateA) });

      // A second client edited too, the server has both
      const docB = new Y.Doc();
      Y.applyUpdate(docB, updateA);
      await manager.post(`/pages/${page.id}/collab/update`, {
        update: encode(makeParagraphUpdate(docB, 'B')),
      });

      const stale = await patchSnapshot(page, 'only A', docA);
      expect(stale.status, JSON.stringify(stale.body)).to.equal(200);
      expect(stale.body.item.content).to.equal('initial');

      const check = await api.manager.get(`/pages/${page.id}`);
      expect(check.body.item.content).to.equal('initial');

      const current = await patchSnapshot(page, 'A and B', docB);
      expect(current.status).to.equal(200);
      expect(current.body.item.content).to.equal('A and B');
    });

    it('rejects snapshots that miss deletions', async () => {
      const page = await createPage({ name: 'Stale deletes', content: 'initial' });
      const manager = await connectAs('manager');
      await manager.post(`/pages/${page.id}/collab/join`);

      const doc = new Y.Doc();
      const update = makeParagraphUpdate(doc, 'Text');
      await manager.post(`/pages/${page.id}/collab/update`, { update: encode(update) });

      const before = new Y.Doc();
      Y.applyUpdate(before, update);

      const beforeVector = Y.encodeStateVector(doc);
      doc.getXmlFragment(FRAGMENT_NAME).delete(0, 1);
      await manager.post(`/pages/${page.id}/collab/update`, {
        update: encode(Y.encodeStateAsUpdate(doc, beforeVector)),
      });

      const stale = await patchSnapshot(page, 'still there', before);
      expect(stale.body.item.content).to.equal('initial');

      const current = await patchSnapshot(page, 'deleted', doc);
      expect(current.body.item.content).to.equal('deleted');
    });

    it('accepts snapshots without a document snapshot', async () => {
      const page = await createPage({ name: 'Legacy', content: 'initial' });

      const response = await api.manager.patch(`/pages/${page.id}`, {
        content: 'legacy',
        fromCollab: true,
      });

      expect(response.body.item.content).to.equal('legacy');
    });
  });

  it('rejects updates of a writer who lost write access with 403', async () => {
    const page = await createPage({ name: 'Downgrade' });
    const editorGrant = await share(page, 'editor', 'editor');

    const editor = await connectAs('editor');
    await editor.post(`/pages/${page.id}/collab/join`);

    const doc = new Y.Doc();
    const okResponse = await editor.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(doc, 'One')),
    });
    expect(okResponse.status).to.equal(200);

    const patchResponse = await api.manager.patch(`/page-permissions/${editorGrant.id}`, {
      canWrite: false,
    });
    expect(patchResponse.status, JSON.stringify(patchResponse.body)).to.equal(200);

    // Permissions are re-checked on every update

    const response = await editor.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(doc, 'Two')),
    });
    expect(response.status).to.equal(403);
  });

  it('removes a socket that lost read access from the room', async () => {
    const page = await createPage({ name: 'Revoke' });
    const viewerGrant = await share(page, 'viewer', 'viewer');

    const manager = await connectAs('manager');
    const viewer = await connectAs('viewer');
    await manager.post(`/pages/${page.id}/collab/join`);
    await viewer.post(`/pages/${page.id}/collab/join`);

    // The access-change fan-out removes the socket from the room
    const deleteResponse = await api.manager.delete(`/page-permissions/${viewerGrant.id}`);
    expect(deleteResponse.status).to.equal(200);

    await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Secret')),
    });

    await new Promise((resolve) => {
      setTimeout(resolve, 150);
    });

    expect(viewer.events.filter(({ event }) => event === 'pageDocUpdate')).to.have.lengthOf(0);
    expect(pageCollab.getRoom(page.id).members.size).to.equal(1);

    // And its awareness and updates now get 404
    const awarenessResponse = await viewer.post(`/pages/${page.id}/collab/awareness`, {
      update: 'AA==',
    });
    expect(awarenessResponse.status).to.be.oneOf([404, 409]);
    expect((await viewer.post(`/pages/${page.id}/collab/join`)).status).to.equal(404);
  });

  it('answers 404 to an update after read access is lost without leaving the room', async () => {
    const page = await createPage({ name: 'Revoke 2' });
    const editorGrant = await share(page, 'editor', 'editor');

    const editor = await connectAs('editor');
    await editor.post(`/pages/${page.id}/collab/join`);

    // Removed behind the fan-out's back
    await PagePermission.qm.deleteOne({ id: editorGrant.id });

    const response = await editor.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Nope')),
    });
    expect(response.status).to.equal(404);
    expect(pageCollab.getRoom(page.id)).to.equal(undefined);
  });

  it('resets the document when the content is replaced through the API', async () => {
    const page = await createPage({ name: 'Reset', content: 'Old' });
    const manager = await connectAs('manager');

    await manager.post(`/pages/${page.id}/collab/join`);
    await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Old')),
    });
    await pageCollab.flushAll();
    expect(await readStoredState(page.id)).to.not.equal(null);

    // A markdown snapshot from a co-editing client keeps the document
    const snapshotResponse = await api.manager.patch(`/pages/${page.id}`, {
      content: 'Old (snapshot)',
      fromCollab: true,
    });
    expect(snapshotResponse.status).to.equal(200);
    expect(snapshotResponse.body.item.content).to.equal('Old (snapshot)');
    expect(pageCollab.getRoom(page.id)).to.not.equal(undefined);

    // A plain content change replaces it
    const response = await api.manager.patch(`/pages/${page.id}`, {
      content: 'New',
    });
    expect(response.status).to.equal(200);

    await manager.waitFor('pageDocReset', (data) => data.pageId === page.id);
    expect(pageCollab.getRoom(page.id)).to.equal(undefined);
    expect(await readStoredState(page.id)).to.equal(null);

    // The socket was removed from the room: it must rejoin, and then rebuilds the document
    const updateResponse = await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Stale')),
    });
    expect(updateResponse.status).to.equal(409);

    const rejoinResponse = await manager.post(`/pages/${page.id}/collab/join`);
    expect(rejoinResponse.body.item.needsInit).to.equal(true);
    expect(getText(decode(rejoinResponse.body.item.state))).to.equal('');
  });

  describe('a client that missed the reset', () => {
    // Joins, builds the document, then the content is replaced through the API
    const buildAndReplace = async (name) => {
      const page = await createPage({ name, content: 'Old' });
      const sleeper = await connectAs('manager');
      const doc = new Y.Doc();

      await sleeper.post(`/pages/${page.id}/collab/join`);
      await sleeper.post(`/pages/${page.id}/collab/update`, {
        update: encode(makeParagraphUpdate(doc, 'Old')),
      });

      const response = await api.manager.patch(`/pages/${page.id}`, { content: 'New' });
      expect(response.status).to.equal(200);
      await sleeper.waitFor('pageDocReset');

      return { page, doc };
    };

    const rejoin = async (page, doc) => {
      const client = await connectAs('manager');
      const response = await client.post(`/pages/${page.id}/collab/join`, {
        stateVector: encode(Y.encodeStateVector(doc)),
      });

      return { client, response };
    };

    const patchSnapshot = (page, content, doc) =>
      api.manager.patch(`/pages/${page.id}`, {
        content,
        fromCollab: true,
        docSnapshot: encode(Y.encodeSnapshot(Y.snapshot(doc))),
      });

    it('is told to reset when it rejoins, and cannot overwrite the content', async () => {
      const { page, doc } = await buildAndReplace('Asleep');
      const { client, response } = await rejoin(page, doc);

      expect(response.status).to.equal(409);
      await client.waitFor('pageDocReset', (data) => data.pageId === page.id);
      expect(pageCollab.getRoom(page.id)).to.equal(undefined);

      const snapshot = await patchSnapshot(page, 'Old', doc);
      expect(snapshot.body.item.content).to.equal('New');
    });

    it('gets the current page before building the document again', async () => {
      const { page } = await buildAndReplace('Asleep, first back');
      const client = await connectAs('manager');

      const response = await client.post(`/pages/${page.id}/collab/join`);
      expect(response.body.item.needsInit).to.equal(true);

      const { item } = await client.waitFor('pageUpdate');
      expect(item).to.include({ id: page.id, content: 'New' });
    });

    it('cannot merge its document into the rebuilt one', async () => {
      const { page, doc } = await buildAndReplace('Asleep, rebuilt by another');

      const other = await connectAs('manager');
      await other.post(`/pages/${page.id}/collab/join`);
      await other.post(`/pages/${page.id}/collab/update`, {
        update: encode(makeParagraphUpdate(new Y.Doc(), 'New')),
      });

      const { response } = await rejoin(page, doc);

      expect(response.status).to.equal(409);
      expect(getText(Y.encodeStateAsUpdate(pageCollab.getRoom(page.id).doc))).to.equal(
        '<paragraph>New</paragraph>',
      );
      expect(pageCollab.getRoom(page.id).members.size).to.equal(1);
    });

    it('does not load the replaced document while it is being reset', async () => {
      const { page } = await buildAndReplace('Race');
      const manager = await connectAs('manager');

      await manager.post(`/pages/${page.id}/collab/join`);
      await manager.post(`/pages/${page.id}/collab/update`, {
        update: encode(makeParagraphUpdate(new Y.Doc(), 'Old again')),
      });

      const reset = pageCollab.reset(page.id);
      await manager.waitFor('pageDocReset', () => true);
      const response = await manager.post(`/pages/${page.id}/collab/join`);
      await reset;

      expect(response.body.item.needsInit).to.equal(true);
      expect(getText(decode(response.body.item.state))).to.equal('');
    });
  });

  it('copies the document when duplicating', async () => {
    const page = await createPage({ name: 'Original' });
    const child = await createPage({ name: 'Child', parentId: page.id });

    const manager = await connectAs('manager');

    await manager.post(`/pages/${page.id}/collab/join`);
    await manager.post(`/pages/${page.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Live edit')),
    });

    await manager.post(`/pages/${child.id}/collab/join`);
    await manager.post(`/pages/${child.id}/collab/update`, {
      update: encode(makeParagraphUpdate(new Y.Doc(), 'Child edit')),
    });

    // Not saved yet: the in-memory document is copied
    const response = await api.manager.post(`/pages/${page.id}/duplicate`);
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    const copy = response.body.item;
    const [childCopy] = response.body.included.pages;

    expect(getText(new Uint8Array(await readStoredState(copy.id)))).to.equal(
      '<paragraph>Live edit</paragraph>',
    );
    expect(getText(new Uint8Array(await readStoredState(childCopy.id)))).to.equal(
      '<paragraph>Child edit</paragraph>',
    );
  });

  it('drops the documents of deleted pages', async () => {
    const page = await createPage({ name: 'Doomed' });
    const child = await createPage({ name: 'Doomed child', parentId: page.id });

    const manager = await connectAs('manager');
    await manager.post(`/pages/${child.id}/collab/join`);
    expect(pageCollab.getRoom(child.id)).to.not.equal(undefined);

    const response = await api.manager.delete(`/pages/${page.id}`);
    expect(response.status).to.equal(200);

    expect(pageCollab.getRoom(child.id)).to.equal(undefined);

    const joinResponse = await manager.post(`/pages/${child.id}/collab/join`);
    expect(joinResponse.status).to.equal(404);
  });
});
