const { expect } = require('chai');
const socketIOClient = require('socket.io-client');
const Y = require('yjs');

const { createUser, createProject, makeApi } = require('../../fixtures');
const pageCollab = require('../../../utils/page-collab');

// The embedded page editor of the mobile app signs its socket requests with an API key (and has no
// cookie or session): joining, editing and the permissions must work as with a session.

const encode = (buffer) => Buffer.from(buffer).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

const makeUpdate = (text) => {
  const doc = new Y.Doc();
  const paragraph = new Y.XmlElement('paragraph');
  paragraph.insert(0, [new Y.XmlText(text)]);
  doc.getXmlFragment('prosemirror').push([paragraph]);

  return encode(Y.encodeStateAsUpdate(doc));
};

const getText = (base64) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, decode(base64));

  return doc.getXmlFragment('prosemirror').toString();
};

const connect = (headers) =>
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
        socket.emit(method, { method, data, url: `/api${url}`, headers }, (jwr) =>
          resolveRequest({ status: jwr.statusCode, body: jwr.body }),
        );
      });

    const events = [];

    ['pageDocUpdate', 'pageUpdate'].forEach((event) => {
      socket.on(event, (data) => events.push({ event, data }));
    });

    const waitFor = (event, timeout = 2000) =>
      new Promise((resolveWait, rejectWait) => {
        const startedAt = Date.now();

        const check = () => {
          const found = events.find((item) => item.event === event);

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
        events,
        waitFor,
        get: (url) => request('get', url),
        post: (url, data) => request('post', url, data),
        patch: (url, data) => request('patch', url, data),
        disconnect: () => socket.disconnect(),
      }),
    );

    socket.on('connect_error', reject);
  });

describe('Page collab with an API key', () => {
  const users = {};
  const apiKeys = {};
  let manager;
  let page;
  let clients = [];

  // The header name is sent as the client writes it
  const connectAs = async (as) => {
    const client = await connect({ 'X-API-Key': apiKeys[as] });
    clients.push(client);

    return client;
  };

  const join = (client) => client.post(`/pages/${page.id}/collab/join`);

  const push = (client, text) =>
    client.post(`/pages/${page.id}/collab/update`, { update: makeUpdate(text) });

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const name of ['manager', 'editor', 'viewer', 'outsider']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ name: `apikey-${name}` });
      const { key } = sails.helpers.utils.generateApiKey();

      // eslint-disable-next-line no-await-in-loop
      await User.qm.updateOne(user.id, { apiKeyHash: sails.helpers.utils.hash(key) });

      users[name] = user;
      apiKeys[name] = key;

      if (name === 'manager') {
        manager = makeApi(accessToken);
      }
    }

    const project = await createProject(users.manager, { name: 'API key collab' });

    const response = await manager.post(`/projects/${project.id}/pages`, {
      position: 65536,
      name: 'Shared',
    });

    page = response.body.item;

    // eslint-disable-next-line no-restricted-syntax
    for (const [name, canWrite] of [
      ['editor', true],
      ['viewer', false],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      await manager.post(`/pages/${page.id}/permissions`, {
        userId: users[name].id,
        canRead: true,
        canWrite,
      });
    }
  });

  afterEach(async () => {
    clients.forEach((client) => client.disconnect());
    clients = [];

    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
  });

  it('lets an editor load the page, join, write and save the content', async () => {
    const editor = await connectAs('editor');
    const viewer = await connectAs('viewer');

    expect((await editor.get('/users/me?subscribe=true')).status).to.equal(200);
    expect((await editor.get(`/pages/${page.id}`)).status).to.equal(200);

    const joined = await join(editor);
    expect(joined.status, JSON.stringify(joined.body)).to.equal(200);
    expect(joined.body.item.canWrite).to.equal(true);
    expect((await join(viewer)).status).to.equal(200);

    expect((await push(editor, 'from the app')).status).to.equal(200);
    await viewer.waitFor('pageDocUpdate');
    expect(getText((await join(viewer)).body.item.state)).to.contain('from the app');

    const state = Y.encodeStateAsUpdate(pageCollab.getRoom(page.id).doc);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, state);

    const saved = await editor.patch(`/pages/${page.id}`, {
      content: 'from the app',
      fromCollab: true,
      docSnapshot: encode(Y.encodeSnapshot(Y.snapshot(doc))),
    });

    expect(saved.status, JSON.stringify(saved.body)).to.equal(200);
    expect(saved.body.item.content).to.equal('from the app');

    // The user rooms are joined too: live page events arrive
    await viewer.get('/users/me?subscribe=true');
    await manager.patch(`/pages/${page.id}`, { name: 'Renamed' });
    await viewer.waitFor('pageUpdate');
  });

  it('lets a viewer read but not write', async () => {
    const viewer = await connectAs('viewer');
    const joined = await join(viewer);

    expect(joined.status).to.equal(200);
    expect(joined.body.item.canWrite).to.equal(false);
    expect((await push(viewer, 'not allowed')).status).to.equal(403);
    expect(getText((await join(viewer)).body.item.state)).to.not.contain('not allowed');

    const patched = await viewer.patch(`/pages/${page.id}`, { content: 'not allowed' });
    expect(patched.status).to.equal(403);
  });

  it('refuses an outsider', async () => {
    const outsider = await connectAs('outsider');

    expect((await join(outsider)).status).to.equal(404);
    expect((await push(outsider, 'intrusion')).status).to.equal(404);
  });

  it('refuses a wrong or missing key', async () => {
    const wrong = await connect({ 'X-API-Key': 'wrong_key' });
    const none = await connect({});
    clients.push(wrong, none);

    expect((await join(wrong)).status).to.equal(401);
    expect((await push(wrong, 'intrusion')).status).to.equal(401);
    expect((await join(none)).status).to.equal(401);
  });
});
