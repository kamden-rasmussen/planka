const { expect } = require('chai');
const socketIOClient = require('socket.io-client');
const Y = require('yjs');

const { createUser, createProject, createBoard, makeApi } = require('../../fixtures');
const { docToSnapshot } = require('../../../utils/sheet-data');

const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

const wait = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const readStoredState = async (sheetId) => {
  const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM sheet WHERE id = $1', [
    sheetId,
  ]);

  return rows[0].yjs_state;
};

// Minimal sails.io client (virtual requests over socket.io), authenticated with an access token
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

    const events = [];

    ['sheetDocUpdate', 'sheetUpdate'].forEach((event) => {
      socket.on(event, (data) => events.push({ event, data }));
    });

    const waitFor = async (event, predicate = () => true, timeout = 2000) => {
      const startedAt = Date.now();

      for (;;) {
        const found = events.find((item) => item.event === event && predicate(item.data));

        if (found) {
          return found.data;
        }

        if (Date.now() - startedAt > timeout) {
          throw new Error(`Timed out waiting for ${event}`);
        }

        // eslint-disable-next-line no-await-in-loop
        await wait(10);
      }
    };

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

    const post = (url, data) => request('post', url, data);
    const patch = (url, data) => request('patch', url, data);

    socket.on('connect', () => resolve({ socket, events, waitFor, post, patch }));
    socket.on('connect_error', reject);
  });

describe('Sheet operations (controllers)', () => {
  const users = {};
  const api = {};
  const accessTokens = {};
  let project;
  const clients = [];

  const createSheet = async (name = 'Ops') => {
    const response = await api.manager.post(`/projects/${project.id}/sheets`, {
      position: 65536,
      name,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const share = async (sheet, as, canWrite) => {
    const response = await api.manager.post(`/sheets/${sheet.id}/permissions`, {
      userId: users[as].id,
      canRead: true,
      canWrite,
      canDelete: false,
      isAdmin: false,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
  };

  const ops = (sheet, operations, as = 'manager') =>
    api[as].post(`/sheets/${sheet.id}/operations`, { operations });

  const apply = async (sheet, operations) => {
    const response = await ops(sheet, operations);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body;
  };

  const getData = async (sheet) =>
    (await api.manager.get(`/sheets/${sheet.id}`)).body.included.data;

  const getRows = async (sheet, query = '') => {
    const response = await api.manager.get(`/sheets/${sheet.id}/rows${query}`);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body;
  };

  // Name (text), Status (select), Done (checkbox), Due (date), Owner (person), Qty (number)
  const createFullSheet = async () => {
    const sheet = await createSheet('Full');

    const body = await apply(sheet, [
      { op: 'addColumn', name: 'Name', type: 'text' },
      {
        op: 'addColumn',
        name: 'Status',
        type: 'select',
        options: [{ name: 'Todo' }, { name: 'Done', color: '#fff' }],
      },
      { op: 'addColumn', name: 'Done', type: 'checkbox' },
      { op: 'addColumn', name: 'Due', type: 'date' },
      { op: 'addColumn', name: 'Owner', type: 'person' },
      { op: 'addColumn', name: 'Qty', type: 'number', width: 100 },
    ]);

    const [name, status, done, due, owner, qty] = body.included.results.map((r) => r.columnId);

    return { sheet, name, status, done, due, owner, qty };
  };

  // A joined socket client with its own document, merging the updates it receives
  const connectAs = async (as, sheet) => {
    const client = await connect(accessTokens[as]);
    clients.push(client);

    const joined = await client.post(`/sheets/${sheet.id}/collab/join`, {});
    expect(joined.status).to.equal(200);

    client.doc = new Y.Doc({ gc: false });
    Y.applyUpdate(client.doc, decode(joined.body.item.state));

    client.socket.on('sheetDocUpdate', ({ update }) => Y.applyUpdate(client.doc, decode(update)));

    return client;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'editor', 'viewer', 'stranger']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ name: `so-${key}` });

      users[key] = user;
      api[key] = makeApi(accessToken);
      accessTokens[key] = accessToken;
    }

    project = await createProject(users.manager, { name: 'Sheet ops project' });

    await createBoard(project, users.manager);
  });

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.socket.disconnect());

    await wait(100);
  });

  it('adds columns and rows with client-style ids and layout', async () => {
    const { sheet, name, status, done } = await createFullSheet();

    const body = await apply(sheet, [
      { op: 'addRow', cells: { Name: 'Alice', Status: 'done', [done]: true } },
      { op: 'addRow', cells: { [name]: 'Bob' } },
    ]);

    const [first, second] = body.included.results;

    expect(first).to.have.property('index', 0);
    expect(first.rowId).to.match(/^[0-9a-f]{16}$/);
    expect(body.item.id).to.equal(sheet.id);
    expect(body.item).to.not.have.property('data');

    const { rows, columns } = body.included.data;
    const doneOption = columns.find((c) => c.id === status).options.find((o) => o.name === 'Done');

    expect(doneOption).to.include({ color: '#fff' });
    expect(doneOption.id).to.match(/^[0-9a-f]{16}$/);
    expect(columns.find((c) => c.id === name)).to.include({
      width: 160,
      type: 'text',
    });
    expect(rows.map((row) => row.id)).to.eql([first.rowId, second.rowId]);
    expect(rows[0].cells).to.eql({
      [name]: 'Alice',
      [status]: doneOption.id,
      [done]: true,
    });
    expect(rows[1].cells).to.eql({ [name]: 'Bob' });

    // Persisted (the room is freed after the request): same structures as the client's
    const doc = new Y.Doc();
    Y.applyUpdate(doc, new Uint8Array(await readStoredState(sheet.id)));

    expect(doc.getMap('cells').get(first.rowId)).to.be.instanceOf(Y.Map);
    expect(doc.getMap('columnDefs').get(name)).to.be.instanceOf(Y.Map);
    expect(doc.getMap('columnDefs').get(status).get('options')).to.be.an('array');
    expect(docToSnapshot(doc)).to.eql(body.included.data);
  });

  it('sets, clears, moves and deletes rows', async () => {
    const { sheet, name, qty, due } = await createFullSheet();

    const created = await apply(sheet, [
      { op: 'addRow', cells: { Name: 'a' } },
      { op: 'addRow', cells: { Name: 'b' } },
      { op: 'addRow', cells: { Name: 'c' }, afterRowId: null },
      { op: 'addRow', cells: { Name: 'd' }, afterRowId: null },
    ]);

    const [a, b, c, d] = created.included.results.map((r) => r.rowId);

    let { data } = (
      await apply(sheet, [
        { op: 'setCell', rowId: a, columnId: qty, value: 4.5 },
        { op: 'setCell', rowId: a, columnId: due, value: '2026-02-28' },
        { op: 'setCell', rowId: b, columnId: name, value: 'B!' },
        { op: 'setCell', rowId: b, columnId: name, value: null },
      ])
    ).included;

    expect(data.rows.map((r) => r.id)).to.eql([d, c, a, b]);
    expect(data.rows[2].cells).to.eql({
      [name]: 'a',
      [qty]: 4.5,
      [due]: '2026-02-28',
    });
    expect(data.rows[3].cells).to.eql({});

    ({ data } = (
      await apply(sheet, [
        { op: 'moveRow', rowId: a, afterRowId: null },
        { op: 'moveRow', rowId: d, afterRowId: b },
        { op: 'deleteRow', rowId: c },
      ])
    ).included);

    expect(data.rows.map((r) => r.id)).to.eql([a, b, d]);
  });

  it('updates, moves and deletes columns', async () => {
    const { sheet, name, status, done, due } = await createFullSheet();

    await apply(sheet, [{ op: 'addRow', cells: { Name: 'x', Status: 'Todo' } }]);

    const todoId = (await getData(sheet)).columns.find((c) => c.id === status).options[0].id;

    let { data } = (
      await apply(sheet, [
        { op: 'updateColumn', columnId: name, name: 'Title', width: 5000 },
        {
          op: 'updateColumn',
          columnId: status,
          options: [{ name: 'todo' }, { name: 'New' }],
        },
        { op: 'moveColumn', columnId: due, afterColumnId: null },
        { op: 'moveColumn', columnId: name, afterColumnId: done },
        { op: 'addColumn', name: 'Extra', type: 'text', afterColumnId: due },
      ])
    ).included;

    expect(data.columns.map((c) => c.name)).to.eql([
      'Due',
      'Extra',
      'Status',
      'Done',
      'Title',
      'Owner',
      'Qty',
    ]);
    expect(data.columns.find((c) => c.id === name).width).to.equal(800);

    const { options } = data.columns.find((c) => c.id === status);

    expect(options.map((o) => o.name)).to.eql(['todo', 'New']);
    expect(options[0].id).to.equal(todoId); // matched by name: the cell is kept
    expect(data.rows[0].cells[status]).to.equal(todoId);

    ({ data } = (
      await apply(sheet, [
        { op: 'updateColumn', columnId: status, options: [{ name: 'Other' }] },
        { op: 'deleteColumn', columnId: name },
      ])
    ).included);

    expect(data.rows[0].cells).to.eql({}); // removed option and column are cleared
    expect(data.columns.map((c) => c.id)).to.not.include(name);
  });

  it('hides and unhides rows', async () => {
    const { sheet, name } = await createFullSheet();

    const created = await apply(sheet, [
      { op: 'addRow', cells: { Name: 'a' } },
      { op: 'addRow', cells: { Name: 'b' }, hidden: true },
    ]);

    const [a, b] = created.included.results.map((r) => r.rowId);

    let { data } = (await apply(sheet, [{ op: 'setRowHidden', rowId: a, hidden: true }])).included;

    expect(data.rows).to.eql([
      { id: a, cells: { [name]: 'a' }, hidden: true },
      { id: b, cells: { [name]: 'b' }, hidden: true },
    ]);

    ({ data } = (
      await apply(sheet, [
        { op: 'setRowHidden', rowId: a, hidden: false },
        { op: 'deleteRow', rowId: b },
      ])
    ).included);

    expect(data.rows).to.eql([{ id: a, cells: { [name]: 'a' } }]);

    const response = await ops(sheet, [{ op: 'setRowHidden', rowId: a, hidden: 'yes' }]);
    expect(response.status).to.equal(422);
  });

  it('merges and unmerges cells, keeping the top-left value', async () => {
    const { sheet, name, status, done, due } = await createFullSheet();

    const created = await apply(sheet, [
      { op: 'addRow', cells: { Name: 'a', Status: 'Todo' } },
      { op: 'addRow', cells: { Name: 'b' } },
      { op: 'addRow', cells: { Name: 'c' } },
    ]);

    const [a, b, c] = created.included.results.map((r) => r.rowId);

    // Corners in any order: stored as top-left / bottom-right
    let body = await apply(sheet, [
      { op: 'mergeCells', rowId: b, columnId: status, endRowId: a, endColumnId: name },
    ]);

    const { mergeId } = body.included.results[0];
    let { data } = body.included;

    expect(data.merges).to.eql([
      { id: mergeId, rowId: a, columnId: name, endRowId: b, endColumnId: status },
    ]);
    expect(data.rows[0].cells).to.eql({ [name]: 'a' });
    expect(data.rows[1].cells).to.eql({});

    // An overlapping merge replaces it
    body = await apply(sheet, [
      { op: 'mergeCells', rowId: b, columnId: status, endRowId: c, endColumnId: done },
    ]);

    ({ data } = body.included);
    expect(data.merges).to.have.length(1);
    expect(data.merges[0]).to.include({
      rowId: b,
      columnId: status,
      endRowId: c,
      endColumnId: done,
    });

    // Unmerging from any of its cells
    ({ data } = (await apply(sheet, [{ op: 'unmergeCells', rowId: c, columnId: done }])).included);
    expect(data).to.not.have.property('merges');

    // Deleting a corner row or column drops the merge
    ({ data } = (
      await apply(sheet, [
        { op: 'mergeCells', rowId: a, columnId: name, endRowId: a, endColumnId: due },
        { op: 'mergeCells', rowId: b, columnId: name, endRowId: c, endColumnId: name },
        { op: 'deleteColumn', columnId: due },
        { op: 'deleteRow', rowId: c },
      ])
    ).included);

    expect(data).to.not.have.property('merges');

    const single = await ops(sheet, [
      { op: 'mergeCells', rowId: a, columnId: name, endRowId: a, endColumnId: name },
    ]);
    expect(single.status).to.equal(422);

    const notMerged = await ops(sheet, [{ op: 'unmergeCells', rowId: a, columnId: name }]);
    expect(notMerged.status).to.equal(422);
  });

  it('validates hidden rows and merges in a client snapshot', async () => {
    const sheet = await createSheet('Snapshot');

    const columns = [{ id: 'c1', name: 'A', type: 'text' }];
    const update = (data) => api.manager.patch(`/sheets/${sheet.id}`, { data });

    let response = await update({
      columns,
      rows: [
        { id: 'r1', cells: {}, hidden: true },
        { id: 'r2', cells: {} },
      ],
      merges: [{ id: 'm1', rowId: 'r1', columnId: 'c1', endRowId: 'r2', endColumnId: 'c1' }],
    });
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    response = await update({ columns, rows: [{ id: 'r1', cells: {}, hidden: 1 }] });
    expect(response.status).to.equal(422);

    response = await update({
      columns,
      rows: [{ id: 'r1', cells: {} }],
      merges: [{ id: 'm1', rowId: 'r1', columnId: 'c1', endRowId: 'gone', endColumnId: 'c1' }],
    });
    expect(response.status).to.equal(422);
  });

  it('accepts person values and rejects unknown users', async () => {
    const { sheet, owner } = await createFullSheet();

    const body = await apply(sheet, [{ op: 'addRow', cells: { Owner: users.editor.id } }]);

    expect(body.included.data.rows[0].cells[owner]).to.equal(users.editor.id);

    const response = await ops(sheet, [{ op: 'addRow', cells: { Owner: '1' } }]);

    expect(response.status).to.equal(422);
  });

  it('answers 422 with the index of the invalid operation, and applies nothing', async () => {
    const { sheet, name, status } = await createFullSheet();
    const before = await getData(sheet);

    const invalid = [
      { op: 'nope' },
      { op: 'setCell', rowId: 'missing', columnId: name, value: 'x' },
      { op: 'addRow', cells: { Nope: 'x' } },
      { op: 'addRow', cells: { Status: 'Unknown' } },
      { op: 'addRow', cells: { Qty: '5' } },
      { op: 'addRow', cells: { Due: '2026-02-30' } },
      { op: 'addRow', cells: { Done: 'yes' } },
      { op: 'addRow', afterRowId: 'missing' },
      { op: 'addColumn', name: 'X', type: 'bogus' },
      { op: 'addColumn', name: 'X', type: 'text', options: [{ name: 'a' }] },
      { op: 'updateColumn', columnId: name, type: 'number' },
      { op: 'updateColumn', columnId: name, options: [{ name: 'a' }] },
      { op: 'updateColumn', columnId: 'missing', name: 'x' },
      { op: 'deleteColumn', columnId: 'missing' },
      { op: 'moveColumn', columnId: name, afterColumnId: 'missing' },
      { op: 'moveRow', rowId: 'missing', afterRowId: null },
    ];

    // eslint-disable-next-line no-restricted-syntax
    for (const operation of invalid) {
      // Valid operations first: they must not be applied either
      // eslint-disable-next-line no-await-in-loop
      const response = await ops(sheet, [
        { op: 'addRow', cells: { Name: 'must not exist' } },
        { op: 'updateColumn', columnId: status, name: 'Renamed' },
        operation,
      ]);

      expect(response.status, JSON.stringify(operation)).to.equal(422);
      expect(response.body, JSON.stringify(operation)).to.include({ index: 2 });
      expect(response.body.message).to.be.a('string');
    }

    expect(await getData(sheet)).to.eql(before);

    // eslint-disable-next-line no-restricted-syntax
    for (const operations of [[], 'x', Array(501).fill({ op: 'addRow' })]) {
      // eslint-disable-next-line no-await-in-loop
      const response = await api.manager.post(`/sheets/${sheet.id}/operations`, { operations });

      expect(response.status).to.be.oneOf([400, 422]);
    }

    expect((await api.manager.post(`/sheets/${sheet.id}/operations`, {})).status).to.equal(400);
    expect(await getData(sheet)).to.eql(before);
  });

  it('lets later operations use the earlier ones of the batch', async () => {
    const sheet = await createSheet('Batch');

    const { data } = (
      await apply(sheet, [
        {
          op: 'addColumn',
          name: 'Tag',
          type: 'select',
          options: [{ name: 'x' }],
        },
        { op: 'addRow', cells: { Tag: 'X' } },
      ])
    ).included;

    expect(data.rows[0].cells[data.columns[0].id]).to.equal(data.columns[0].options[0].id);
  });

  it('checks permissions', async () => {
    const sheet = await createSheet('Perms');
    await share(sheet, 'viewer', false);
    await share(sheet, 'editor', true);

    const operations = [{ op: 'addColumn', name: 'A', type: 'text' }];

    expect((await ops(sheet, operations, 'stranger')).status).to.equal(404);
    expect((await ops(sheet, operations, 'viewer')).status).to.equal(403);
    expect((await ops(sheet, operations, 'editor')).status).to.equal(200);
    expect((await api.manager.post('/sheets/1/operations', { operations })).status).to.equal(404);

    expect((await api.stranger.get(`/sheets/${sheet.id}/rows`)).status).to.equal(404);
    expect((await api.viewer.get(`/sheets/${sheet.id}/rows`)).status).to.equal(200);
  });

  it('refreshes the data, and a client snapshot after it is not rejected as stale', async () => {
    const { sheet, name } = await createFullSheet();

    await share(sheet, 'editor', true);

    const editor = await connectAs('editor', sheet);
    const body = await apply(sheet, [{ op: 'addRow', cells: { Name: 'Live' } }]);

    expect((await getData(sheet)).rows[0].cells[name]).to.equal('Live');
    expect(await getData(sheet)).to.eql(body.included.data);

    // The editor merged the update, edits, and serializes its document: the newest snapshot
    await editor.waitFor('sheetDocUpdate');

    const rowId = editor.doc.getArray('rows').get(0);
    editor.doc.getMap('cells').get(rowId).set(name, 'Edited');

    const response = await editor.patch(`/sheets/${sheet.id}`, {
      data: docToSnapshot(editor.doc),
      fromCollab: true,
      docSnapshot: Buffer.from(Y.encodeSnapshot(Y.snapshot(editor.doc))).toString('base64'),
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect((await getData(sheet)).rows[0].cells[name]).to.equal('Edited');
  });

  it('broadcasts a sheetDocUpdate that connected clients merge', async () => {
    const { sheet, name } = await createFullSheet();
    await share(sheet, 'editor', true);

    const manager = await connectAs('manager', sheet);
    const editor = await connectAs('editor', sheet);

    // A concurrent local edit of the manager, not pushed
    manager.doc.getArray('rows').push(['local']);

    const body = await apply(sheet, [
      { op: 'addRow', cells: { Name: 'One' } },
      { op: 'addRow', cells: { Name: 'Two' }, afterRowId: null },
      { op: 'addColumn', name: 'New', type: 'text' },
    ]);

    await manager.waitFor('sheetDocUpdate', (payload) => payload.sheetId === sheet.id);
    await editor.waitFor('sheetDocUpdate', (payload) => payload.sheetId === sheet.id);

    const merged = docToSnapshot(manager.doc);

    expect(merged.rows.map((row) => row.cells[name]).filter(Boolean)).to.eql(['Two', 'One']);
    expect(merged.columns).to.eql(body.included.data.columns);
    expect(docToSnapshot(editor.doc)).to.eql(body.included.data);

    // The room is open: the document is saved after the save delay or when it closes
    manager.socket.disconnect();
    editor.socket.disconnect();
    clients.splice(0);
    await wait(300);

    const doc = new Y.Doc();
    Y.applyUpdate(doc, new Uint8Array(await readStoredState(sheet.id)));

    expect(doc.getArray('rows').toArray()).to.include.members(
      body.included.data.rows.map((r) => r.id),
    );
  });

  it('sends sheetUpdate to the readers, without the data', async () => {
    const sheet = await createSheet('Events');
    const sent = [];
    const original = sails.helpers.sheets.broadcast;

    sails.helpers.sheets.broadcast = {
      with: async (values) => {
        sent.push(values);
      },
    };

    try {
      await apply(sheet, [{ op: 'addColumn', name: 'A', type: 'text' }]);
    } finally {
      sails.helpers.sheets.broadcast = original;
    }

    const messages = _.flatMap(sent, (entry) => entry.messages);

    expect(messages.map(({ event, data }) => `${event}:${data.item.id}`)).to.eql([
      `sheetUpdate:${sheet.id}`,
    ]);
    expect(messages[0].data.item).to.not.have.property('data');
  });

  it('builds the document from the data of a sheet that has none', async () => {
    const sheet = await createSheet('Legacy');

    const data = {
      columns: [{ id: 'c1', name: 'Name', type: 'text', width: 160, options: [] }],
      rows: [{ id: 'r1', cells: { c1: 'old' } }],
    };

    expect((await api.manager.patch(`/sheets/${sheet.id}`, { data })).status).to.equal(200);

    const body = await apply(sheet, [{ op: 'addRow', cells: { Name: 'new' } }]);

    expect(body.included.data.rows.map((row) => row.cells.c1)).to.eql(['old', 'new']);
  });

  describe('GET rows', () => {
    it('returns display values, and paginates', async () => {
      const { sheet } = await createFullSheet();

      await apply(sheet, [
        {
          op: 'addRow',
          cells: {
            Name: 'Alice',
            Status: 'Done',
            Done: true,
            Due: '2026-03-04',
            Owner: users.editor.id,
            Qty: 7,
          },
        },
        ...['b', 'c', 'd', 'e'].map((Name) => ({
          op: 'addRow',
          cells: { Name },
        })),
      ]);

      const response = await getRows(sheet);

      expect(response.columns.map((c) => [c.name, c.type])).to.eql([
        ['Name', 'text'],
        ['Status', 'select'],
        ['Done', 'checkbox'],
        ['Due', 'date'],
        ['Owner', 'person'],
        ['Qty', 'number'],
      ]);
      expect(response.columns[1].options.map((o) => o.name)).to.eql(['Todo', 'Done']);
      expect(response).to.include({ total: 5, limit: 200, offset: 0 });
      expect(response.rows).to.have.length(5);
      expect(response.rows[0].cells).to.eql({
        Name: 'Alice',
        Status: 'Done',
        Done: true,
        Due: '2026-03-04',
        Owner: users.editor.name,
        Qty: 7,
      });
      expect(response.rows[1].cells).to.eql({
        Name: 'b',
        Status: null,
        Done: false,
        Due: null,
        Owner: null,
        Qty: null,
      });

      const page = await getRows(sheet, '?limit=2&offset=3');

      expect(page.rows.map((row) => row.cells.Name)).to.eql(['d', 'e']);
      expect(page).to.include({ total: 5, limit: 2, offset: 3 });

      expect((await api.manager.get(`/sheets/${sheet.id}/rows?limit=1001`)).status).to.equal(400);
    });

    it('marks hidden rows and lists merges', async () => {
      const { sheet, name, status } = await createFullSheet();

      const created = await apply(sheet, [
        { op: 'addRow', cells: { Name: 'a' } },
        { op: 'addRow', cells: { Name: 'b' }, hidden: true },
      ]);

      const [a, b] = created.included.results.map((r) => r.rowId);
      await apply(sheet, [
        { op: 'mergeCells', rowId: a, columnId: name, endRowId: a, endColumnId: status },
      ]);

      const response = await getRows(sheet);

      expect(response.rows.map((row) => row.hidden)).to.eql([undefined, true]);
      expect(response.rows[1].id).to.equal(b);
      expect(response.merges).to.have.length(1);
      expect(response.merges[0]).to.include({ rowId: a, columnId: name, endColumnId: status });
    });

    it('reads an empty sheet', async () => {
      const sheet = await createSheet('Empty');

      expect(await getRows(sheet)).to.eql({
        columns: [],
        rows: [],
        merges: [],
        total: 0,
        limit: 200,
        offset: 0,
      });
    });
  });
});
