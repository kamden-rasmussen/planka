const { expect } = require('chai');
const Y = require('yjs');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');
const { buildState } = require('../../../utils/sheet-data');

const encode = (buffer) => Buffer.from(buffer).toString('base64');

describe('Sheets (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let board;

  const buildSnapshot = () => ({
    columns: [
      { id: 'c1', name: 'Name', type: 'text', width: 200, options: [] },
      { id: 'c2', name: 'Qty', type: 'number', width: 100, options: [] },
      { id: 'c3', name: 'When', type: 'date', width: 120, options: [] },
      { id: 'c4', name: 'Done', type: 'checkbox', width: 80, options: [] },
      {
        id: 'c5',
        name: 'Status',
        type: 'select',
        width: 120,
        options: [
          { id: 'o1', name: 'Open, now', color: 'blue' },
          { id: 'o2', name: 'Closed', color: 'gray' },
        ],
      },
      { id: 'c6', name: 'Who', type: 'person', width: 120, options: [] },
    ],
    rows: [
      {
        id: 'r1',
        cells: {
          c1: 'Say "hi"',
          c2: 3,
          c3: '2026-12-25',
          c4: true,
          c5: 'o1',
          c6: users.owner.id,
        },
      },
      { id: 'r2', cells: { c1: 'line\nbreak', c4: false } },
    ],
  });

  const createSheet = async (as, values = {}, projectId = project.id) => {
    const response = await api[as].post(`/projects/${projectId}/sheets`, {
      position: 65536,
      name: 'Sheet',
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const setData = async (sheet, data) => {
    await Sheet.qm.setDataById(sheet.id, data);
    await Sheet.qm.setYjsStateById(sheet.id, buildState(data));
  };

  const grant = async (sheet, user, rights) => {
    const response = await api.owner.post(`/sheets/${sheet.id}/permissions`, {
      userId: user.id,
      ...rights,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['manager', User.Roles.PROJECT_OWNER],
      ['owner', User.Roles.BOARD_USER],
      ['sheetAdmin', User.Roles.BOARD_USER],
      ['writer', User.Roles.BOARD_USER],
      ['reader', User.Roles.BOARD_USER],
      ['deleter', User.Roles.BOARD_USER],
      ['newcomer', User.Roles.BOARD_USER],
      ['outsider', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    // A private project: the admin is neither a manager nor a board member of it
    project = await createProject(users.manager, { name: 'Sheets project' });
    board = await createBoard(project, users.manager, { name: 'Sheets board' });

    await addBoardMember(board, users.owner);
  });

  describe('CRUD', () => {
    let sheet;

    it('creates a sheet owned by the creator', async () => {
      const response = await api.owner.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Speakers',
        boardId: board.id,
      });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);

      sheet = response.body.item;

      expect(sheet).to.include({
        projectId: project.id,
        boardId: board.id,
        name: 'Speakers',
        ownerUserId: users.owner.id,
        createdById: users.owner.id,
        updatedById: users.owner.id,
      });
      expect(sheet).to.not.have.any.keys('data', 'yjsState', 'yjs_state');
      expect(response.body.included.sheetPermissions).to.deep.equal([]);
    });

    it('rejects a board of another project', async () => {
      const otherProject = await createProject(users.manager, { name: 'Other' });
      const otherBoard = await createBoard(otherProject, users.manager);

      const response = await api.owner.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Nope',
        boardId: otherBoard.id,
      });

      expect(response.status).to.equal(422);
    });

    it('reads a sheet with its (empty) data', async () => {
      const response = await api.owner.get(`/sheets/${sheet.id}`);

      expect(response.status).to.equal(200);
      expect(response.body.item.id).to.equal(sheet.id);
      expect(response.body.included.sheetPermissions).to.deep.equal([]);
      expect(response.body.included.data).to.equal(null);
      expect(response.body.included.users.map(({ id }) => id)).to.include(users.owner.id);
    });

    it('lists accessible sheets without their data', async () => {
      await setData(sheet, buildSnapshot());

      const response = await api.owner.get('/sheets');

      expect(response.status).to.equal(200);

      const item = response.body.items.find(({ id }) => id === sheet.id);

      expect(item).to.not.equal(undefined);
      expect(item).to.not.have.property('data');
      expect(response.body.included.projects.map(({ id }) => id)).to.include(project.id);
      expect(response.body.included.boards.map(({ id }) => id)).to.include(board.id);
      expect(response.body.included).to.include.keys(
        'sheetPermissions',
        'users',
        'projectManagers',
      );
    });

    it('returns the data of a sheet', async () => {
      const response = await api.owner.get(`/sheets/${sheet.id}`);

      expect(response.body.included.data).to.deep.equal(buildSnapshot());
    });

    it('updates a sheet', async () => {
      const response = await api.owner.patch(`/sheets/${sheet.id}`, {
        name: 'Speakers v2',
        position: 1,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({
        name: 'Speakers v2',
        position: 1,
        updatedById: users.owner.id,
      });
    });

    it('rejects an empty name', async () => {
      const response = await api.owner.patch(`/sheets/${sheet.id}`, { name: '' });

      expect(response.status).to.equal(400);
    });

    it('moves a sheet to no board, and only to a board of its project', async () => {
      const response = await api.owner.patch(`/sheets/${sheet.id}`, { boardId: null });

      expect(response.status).to.equal(200);
      expect(response.body.item.boardId).to.equal(null);

      const otherProject = await createProject(users.manager, { name: 'Elsewhere' });
      const otherBoard = await createBoard(otherProject, users.manager);

      const badResponse = await api.owner.patch(`/sheets/${sheet.id}`, {
        boardId: otherBoard.id,
      });

      expect(badResponse.status).to.equal(422);
    });

    it('transfers the ownership', async () => {
      const own = await createSheet('owner', { name: 'Transfer' });

      const response = await api.owner.patch(`/sheets/${own.id}`, {
        ownerUserId: users.sheetAdmin.id,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.ownerUserId).to.equal(users.sheetAdmin.id);

      const again = await api.owner.patch(`/sheets/${own.id}`, {
        ownerUserId: users.owner.id,
      });

      expect(again.status).to.equal(404); // The former owner has no access any more
    });

    it('deletes a sheet with its permissions', async () => {
      await grant(sheet, users.reader, { canRead: true });

      const response = await api.owner.delete(`/sheets/${sheet.id}`);

      expect(response.status).to.equal(200);
      expect(response.body.item.id).to.equal(sheet.id);

      expect(await Sheet.qm.getOneById(sheet.id)).to.equal(undefined);
      expect(await SheetPermission.qm.getBySheetId(sheet.id)).to.have.lengthOf(0);
      expect((await api.owner.get(`/sheets/${sheet.id}`)).status).to.equal(404);
    });
  });

  describe('permissions matrix', () => {
    const rightsByKey = {
      sheetAdmin: { isAdmin: true },
      writer: { canWrite: true },
      reader: { canRead: true },
      deleter: { canDelete: true },
    };

    const makeSheet = async () => {
      const sheet = await createSheet('owner', { name: 'Matrix' });

      // eslint-disable-next-line no-restricted-syntax
      for (const [key, rights] of Object.entries(rightsByKey)) {
        // eslint-disable-next-line no-await-in-loop
        await grant(sheet, users[key], rights);
      }

      return sheet;
    };

    it('normalizes grants: write, delete and admin imply read', async () => {
      const sheet = await makeSheet();
      const grants = await SheetPermission.qm.getBySheetId(sheet.id);
      const byUserId = _.keyBy(grants, 'userId');

      expect(byUserId[users.writer.id]).to.include({ canRead: true, canWrite: true });
      expect(byUserId[users.deleter.id]).to.include({ canRead: true, canDelete: true });
      expect(byUserId[users.sheetAdmin.id]).to.include({
        canRead: true,
        canWrite: true,
        canDelete: true,
        isAdmin: true,
      });
    });

    [
      // key, read, write, delete, share
      ['owner', 200, 200, 200, 200],
      ['sheetAdmin', 200, 200, 200, 200],
      ['manager', 200, 200, 200, 200],
      ['admin', 200, 200, 200, 200],
      ['writer', 200, 200, 403, 403],
      ['reader', 200, 403, 403, 403],
      ['deleter', 200, 403, 200, 403],
      ['outsider', 404, 404, 404, 404],
    ].forEach(([key, readStatus, writeStatus, deleteStatus, shareStatus]) => {
      it(`gives ${key} the expected rights`, async () => {
        const sheet = await makeSheet();

        expect((await api[key].get(`/sheets/${sheet.id}`)).status, 'read').to.equal(readStatus);

        expect(
          (await api[key].patch(`/sheets/${sheet.id}`, { name: `By ${key}` })).status,
          'write',
        ).to.equal(writeStatus);

        expect(
          (
            await api[key].post(`/sheets/${sheet.id}/permissions`, {
              userId: users.newcomer.id,
              canRead: true,
            })
          ).status,
          'share',
        ).to.equal(shareStatus);

        expect((await api[key].get(`/sheets/${sheet.id}/export.csv`)).status, 'export').to.equal(
          readStatus,
        );

        expect((await api[key].delete(`/sheets/${sheet.id}`)).status, 'delete').to.equal(
          deleteStatus,
        );
      });
    });

    it('lists the sheets by access: admins see all of them, outsiders none of them', async () => {
      const sheet = await makeSheet();

      const idsOf = async (key) => (await api[key].get('/sheets')).body.items.map(({ id }) => id);

      expect(await idsOf('admin')).to.include(sheet.id);
      expect(await idsOf('manager')).to.include(sheet.id);
      expect(await idsOf('reader')).to.include(sheet.id);
      expect(await idsOf('outsider')).to.not.include(sheet.id);
    });

    it('lets the admin see a sheet of a private project', async () => {
      const privateProject = await createProject(users.manager, { name: 'Private' });
      const sheet = await createSheet('manager', { name: 'Hidden' }, privateProject.id);

      expect((await api.admin.get(`/sheets/${sheet.id}`)).status).to.equal(200);
      expect((await api.admin.get('/sheets')).body.items.map(({ id }) => id)).to.include(sheet.id);
    });

    it('requires being a manager or a board member to create a sheet', async () => {
      const response = await api.outsider.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Nope',
      });

      expect(response.status).to.equal(404);
    });

    it('lets users leave a sheet by deleting their own grant', async () => {
      const sheet = await makeSheet();
      const grants = await SheetPermission.qm.getBySheetId(sheet.id);
      const readerGrant = grants.find((item) => item.userId === users.reader.id);

      expect((await api.reader.delete(`/sheet-permissions/${readerGrant.id}`)).status).to.equal(
        200,
      );
      expect((await api.reader.get(`/sheets/${sheet.id}`)).status).to.equal(404);
    });

    it('updates a grant', async () => {
      const sheet = await makeSheet();
      const grants = await SheetPermission.qm.getBySheetId(sheet.id);
      const readerGrant = grants.find((item) => item.userId === users.reader.id);

      const response = await api.owner.patch(`/sheet-permissions/${readerGrant.id}`, {
        canWrite: true,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({ canRead: true, canWrite: true });
      expect(
        (await api.reader.patch(`/sheets/${sheet.id}`, { name: 'Now allowed' })).status,
      ).to.equal(200);
    });

    it('lists the shareable users for managers only', async () => {
      const sheet = await makeSheet();

      const response = await api.owner.get(`/sheets/${sheet.id}/shareable-users?search=read`);

      expect(response.status).to.equal(200);
      expect(response.body.items.map(({ id }) => id)).to.include(users.reader.id);
      expect(response.body.items[0]).to.not.have.property('email');

      expect((await api.reader.get(`/sheets/${sheet.id}/shareable-users`)).status).to.equal(403);
      expect((await api.outsider.get(`/sheets/${sheet.id}/shareable-users`)).status).to.equal(404);
    });
  });

  describe('templates and duplicates', () => {
    let template;

    before(async () => {
      template = await createSheet('owner', { name: 'Template' });
      await setData(template, buildSnapshot());
    });

    it('creates a sheet from the columns of a template', async () => {
      const sheet = await createSheet('owner', {
        name: 'From template',
        templateSheetId: template.id,
        includeRows: false,
      });

      const data = await Sheet.qm.getDataById(sheet.id);

      expect(data.columns).to.deep.equal(buildSnapshot().columns);
      expect(data.rows).to.deep.equal([]);

      const doc = new Y.Doc();
      const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM sheet WHERE id = $1', [
        sheet.id,
      ]);
      Y.applyUpdate(doc, new Uint8Array(rows[0].yjs_state));

      expect(doc.getArray('columns').toArray()).to.deep.equal(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
      expect(doc.getArray('rows').length).to.equal(0);
      expect(doc.getMap('columnDefs').get('c5').get('type')).to.equal('select');
    });

    it('creates a sheet from the columns and rows of a template', async () => {
      const sheet = await createSheet('owner', {
        name: 'With rows',
        templateSheetId: template.id,
        includeRows: true,
      });

      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(buildSnapshot());

      const doc = new Y.Doc();
      const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM sheet WHERE id = $1', [
        sheet.id,
      ]);
      Y.applyUpdate(doc, new Uint8Array(rows[0].yjs_state));

      expect(doc.getArray('rows').toArray()).to.deep.equal(['r1', 'r2']);
      expect(doc.getMap('cells').get('r1').get('c2')).to.equal(3);
    });

    it('keeps the rows built from a template reset by a data PATCH', async () => {
      const resetTemplate = await createSheet('owner', { name: 'Reset template' });

      const response = await api.owner.patch(`/sheets/${resetTemplate.id}`, {
        data: buildSnapshot(),
      });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);

      // An open but empty document is persisted as an empty state
      await sails.sendNativeQuery('UPDATE sheet SET yjs_state = $1 WHERE id = $2', [
        Buffer.from(Y.encodeStateAsUpdate(new Y.Doc())),
        resetTemplate.id,
      ]);

      const sheet = await createSheet('owner', {
        name: 'From reset template',
        templateSheetId: resetTemplate.id,
        includeRows: true,
      });

      const { rows } = await sails.sendNativeQuery(
        'SELECT yjs_state, octet_length(yjs_state) AS size FROM sheet WHERE id = $1',
        [sheet.id],
      );

      expect(rows[0].size).to.be.above(2);

      const doc = new Y.Doc();
      Y.applyUpdate(doc, new Uint8Array(rows[0].yjs_state));

      expect(doc.getArray('rows').toArray()).to.deep.equal(['r1', 'r2']);
      expect(doc.getMap('cells').get('r1').get('c2')).to.equal(3);
    });

    it('answers 404 for a template the user cannot read', async () => {
      const response = await api.outsider.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Nope',
        templateSheetId: template.id,
      });

      expect(response.status).to.equal(404);

      const unreadable = await api.owner.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Nope',
        templateSheetId: '1',
      });

      expect(unreadable.status).to.equal(404);
    });

    it('does not let a user without read access use a template', async () => {
      // A board member who cannot read the template
      await addBoardMember(board, users.newcomer);

      const response = await api.newcomer.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Nope',
        templateSheetId: template.id,
      });

      expect(response.status).to.equal(404);
    });

    it('duplicates a sheet with its rows, owned by the duplicator', async () => {
      await grant(template, users.reader, { canRead: true });

      const response = await api.reader.post(`/sheets/${template.id}/duplicate`, {});

      // A reader who is not a board member cannot create sheets in the project
      expect(response.status).to.equal(403);

      const ownerResponse = await api.owner.post(`/sheets/${template.id}/duplicate`, {
        name: 'Copy',
      });

      expect(ownerResponse.status, JSON.stringify(ownerResponse.body)).to.equal(200);
      expect(ownerResponse.body.item).to.include({
        name: 'Copy',
        ownerUserId: users.owner.id,
        projectId: project.id,
      });
      expect(ownerResponse.body.item.id).to.not.equal(template.id);
      expect(await Sheet.qm.getDataById(ownerResponse.body.item.id)).to.deep.equal(buildSnapshot());
      expect(await SheetPermission.qm.getBySheetId(ownerResponse.body.item.id)).to.have.lengthOf(0);
    });

    it('duplicates a sheet without its rows', async () => {
      const response = await api.owner.post(`/sheets/${template.id}/duplicate`, {
        includeRows: false,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.name).to.equal('Template (copy)');

      const data = await Sheet.qm.getDataById(response.body.item.id);

      expect(data.columns).to.have.lengthOf(6);
      expect(data.rows).to.deep.equal([]);
    });
  });

  describe('snapshots', () => {
    let sheet;

    before(async () => {
      sheet = await createSheet('owner', { name: 'Snapshots' });
    });

    const patchData = (data, extra = {}) =>
      api.owner.patch(`/sheets/${sheet.id}`, { data, ...extra });

    it('stores a valid snapshot', async () => {
      const response = await patchData(buildSnapshot(), { fromCollab: true });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(response.body.item).to.not.have.property('data');
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(buildSnapshot());
    });

    it('requires write access to store a snapshot', async () => {
      await grant(sheet, users.reader, { canRead: true });

      const response = await api.reader.patch(`/sheets/${sheet.id}`, {
        data: { columns: [], rows: [] },
        fromCollab: true,
      });

      expect(response.status).to.equal(403);
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(buildSnapshot());
    });

    const invalid = {
      'a non-object': 'nope',
      'missing rows': { columns: [] },
      'a column of an unknown type': {
        columns: [{ id: 'c1', name: 'A', type: 'formula' }],
        rows: [],
      },
      'a column without an id': { columns: [{ name: 'A', type: 'text' }], rows: [] },
      'duplicate column ids': {
        columns: [
          { id: 'c1', name: 'A', type: 'text' },
          { id: 'c1', name: 'B', type: 'text' },
        ],
        rows: [],
      },
      'a row without cells': {
        columns: [{ id: 'c1', name: 'A', type: 'text' }],
        rows: [{ id: 'r1' }],
      },
      'a number in a text column': {
        columns: [{ id: 'c1', name: 'A', type: 'text' }],
        rows: [{ id: 'r1', cells: { c1: 5 } }],
      },
      'a string in a number column': {
        columns: [{ id: 'c1', name: 'A', type: 'number' }],
        rows: [{ id: 'r1', cells: { c1: '5' } }],
      },
      'a malformed date': {
        columns: [{ id: 'c1', name: 'A', type: 'date' }],
        rows: [{ id: 'r1', cells: { c1: '25/12/2026' } }],
      },
      'an impossible date': {
        columns: [{ id: 'c1', name: 'A', type: 'date' }],
        rows: [{ id: 'r1', cells: { c1: '2026-02-31' } }],
      },
      'a string in a checkbox column': {
        columns: [{ id: 'c1', name: 'A', type: 'checkbox' }],
        rows: [{ id: 'r1', cells: { c1: 'yes' } }],
      },
      'a number in a select column': {
        columns: [{ id: 'c1', name: 'A', type: 'select', options: [] }],
        rows: [{ id: 'r1', cells: { c1: 1 } }],
      },
      'a number in a person column': {
        columns: [{ id: 'c1', name: 'A', type: 'person' }],
        rows: [{ id: 'r1', cells: { c1: 1 } }],
      },
      'malformed select options': {
        columns: [{ id: 'c1', name: 'A', type: 'select', options: ['a'] }],
        rows: [],
      },
    };

    Object.entries(invalid).forEach(([title, data]) => {
      it(`rejects ${title} with 422`, async () => {
        const response = await patchData(data, { fromCollab: true });

        expect(response.status, JSON.stringify(response.body)).to.equal(422);
        expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(buildSnapshot());
      });
    });

    it('accepts empty (null) cells', async () => {
      const data = {
        columns: [{ id: 'c1', name: 'A', type: 'number' }],
        rows: [{ id: 'r1', cells: { c1: null } }],
      };

      expect((await patchData(data, { fromCollab: true })).status).to.equal(200);
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(data);
    });

    it('ignores a stale snapshot (200, data unchanged) and stores a current one', async () => {
      const data = buildSnapshot();

      await setData(sheet, data);

      // Older than the server's document: an empty document
      const staleSnapshot = encode(Y.encodeSnapshot(Y.snapshot(new Y.Doc({ gc: false }))));

      const newData = { columns: data.columns, rows: [] };

      const staleResponse = await patchData(newData, {
        fromCollab: true,
        docSnapshot: staleSnapshot,
      });

      expect(staleResponse.status, JSON.stringify(staleResponse.body)).to.equal(200);
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(data);

      // Serialized from the server's document
      const doc = new Y.Doc({ gc: false });
      const { rows } = await sails.sendNativeQuery('SELECT yjs_state FROM sheet WHERE id = $1', [
        sheet.id,
      ]);
      Y.applyUpdate(doc, new Uint8Array(rows[0].yjs_state));
      const currentSnapshot = encode(Y.encodeSnapshot(Y.snapshot(doc)));

      const currentResponse = await patchData(newData, {
        fromCollab: true,
        docSnapshot: currentSnapshot,
      });

      expect(currentResponse.status).to.equal(200);
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(newData);
    });

    it('still applies the other values of a stale request', async () => {
      const staleSnapshot = encode(Y.encodeSnapshot(Y.snapshot(new Y.Doc({ gc: false }))));

      await setData(sheet, buildSnapshot());

      const response = await patchData(
        { columns: [], rows: [] },
        { fromCollab: true, docSnapshot: staleSnapshot, name: 'Renamed' },
      );

      expect(response.status).to.equal(200);
      expect(response.body.item.name).to.equal('Renamed');
      expect(await Sheet.qm.getDataById(sheet.id)).to.deep.equal(buildSnapshot());
    });
  });

  describe('CSV export', () => {
    it('exports the snapshot, with option names and user names', async () => {
      const sheet = await createSheet('owner', { name: 'My: sheet/1' });

      await setData(sheet, buildSnapshot());

      const response = await api.owner.get(`/sheets/${sheet.id}/export.csv`);

      expect(response.status).to.equal(200);
      expect(response.headers['content-type']).to.match(/^text\/csv/);
      expect(response.headers['content-disposition']).to.match(
        /^attachment; filename="[^"]+\.csv"$/,
      );

      expect(response.text).to.equal(
        [
          'Name,Qty,When,Done,Status,Who',
          `"Say ""hi""",3,2026-12-25,true,"Open, now",owner`,
          '"line\nbreak",,,false,,',
          '',
        ].join('\r\n'),
      );
    });

    it('exports a sheet without data as an empty file', async () => {
      const sheet = await createSheet('owner', { name: 'Empty' });

      const response = await api.owner.get(`/sheets/${sheet.id}/export.csv`);

      expect(response.status).to.equal(200);
      expect(response.text.trim()).to.equal('');
    });
  });

  describe('fan-out', () => {
    let sent = [];
    let originalBroadcast;

    const eventsFor = (userId) =>
      _.flatMap(
        sent.filter((entry) => entry.userIds.includes(userId)),
        (entry) => entry.messages.map(({ event, data }) => `${event}:${data.item.id}`),
      );

    before(() => {
      originalBroadcast = sails.helpers.sheets.broadcast;
      sails.helpers.sheets.broadcast = {
        with: async (values) => {
          sent.push(values);
        },
      };
    });

    after(() => {
      sails.helpers.sheets.broadcast = originalBroadcast;
    });

    beforeEach(() => {
      sent = [];
    });

    it('sends sheetCreate to the readers (owner, admins, project managers)', async () => {
      const sheet = await createSheet('owner', { name: 'Fan' });

      const expectedEvent = `sheetCreate:${sheet.id}`;

      expect(eventsFor(users.owner.id)).to.include(expectedEvent);
      expect(eventsFor(users.admin.id)).to.include(expectedEvent);
      expect(eventsFor(users.manager.id)).to.include(expectedEvent);
      expect(eventsFor(users.outsider.id)).to.not.include(expectedEvent);
    });

    it('sends sheetUpdate to the readers only, and not the data', async () => {
      const sheet = await createSheet('owner', { name: 'Fan update' });
      await grant(sheet, users.reader, { canRead: true });

      sent = [];

      await api.owner.patch(`/sheets/${sheet.id}`, {
        name: 'Renamed',
        data: buildSnapshot(),
        fromCollab: true,
      });

      expect(eventsFor(users.reader.id)).to.deep.equal([`sheetUpdate:${sheet.id}`]);
      expect(eventsFor(users.outsider.id)).to.deep.equal([]);

      sent.forEach((entry) =>
        entry.messages.forEach(({ data }) => expect(data.item).to.not.have.property('data')),
      );
    });

    it('gives a new grantee the sheet and its grants, and takes them away on revoke', async () => {
      const sheet = await createSheet('owner', { name: 'Fan access' });

      sent = [];

      const permission = await grant(sheet, users.newcomer, { canWrite: true });

      expect(eventsFor(users.newcomer.id)).to.deep.equal([
        `sheetCreate:${sheet.id}`,
        `sheetPermissionCreate:${permission.id}`,
      ]);

      sent = [];

      const response = await api.owner.delete(`/sheet-permissions/${permission.id}`);
      expect(response.status).to.equal(200);

      expect(eventsFor(users.newcomer.id)).to.include(`sheetDelete:${sheet.id}`);
      expect(eventsFor(users.newcomer.id)).to.not.include(`sheetCreate:${sheet.id}`);
    });

    it('moves a sheet from one owner to the other on a transfer', async () => {
      const sheet = await createSheet('owner', { name: 'Fan transfer' });

      sent = [];

      const response = await api.owner.patch(`/sheets/${sheet.id}`, {
        ownerUserId: users.sheetAdmin.id,
      });
      expect(response.status).to.equal(200);

      expect(eventsFor(users.sheetAdmin.id)).to.include(`sheetCreate:${sheet.id}`);
      expect(eventsFor(users.owner.id)).to.include(`sheetDelete:${sheet.id}`);
      expect(eventsFor(users.manager.id)).to.not.include(`sheetDelete:${sheet.id}`);
    });

    it('sends sheetDelete to the former readers', async () => {
      const sheet = await createSheet('owner', { name: 'Fan delete' });
      await grant(sheet, users.reader, { canRead: true });

      sent = [];

      await api.owner.delete(`/sheets/${sheet.id}`);

      expect(eventsFor(users.reader.id)).to.deep.equal([`sheetDelete:${sheet.id}`]);
      expect(eventsFor(users.admin.id)).to.deep.equal([`sheetDelete:${sheet.id}`]);
      expect(eventsFor(users.outsider.id)).to.deep.equal([]);
    });
  });

  describe('cascades', () => {
    it('deletes the sheets and permissions of a deleted project', async () => {
      const doomed = await createProject(users.manager, { name: 'Doomed' });
      const sheet = await createSheet('manager', { name: 'Gone' }, doomed.id);

      await SheetPermission.qm.createOne({
        sheetId: sheet.id,
        userId: users.reader.id,
        canRead: true,
      });

      const response = await api.manager.delete(`/projects/${doomed.id}`);

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(await Sheet.qm.getOneById(sheet.id)).to.equal(undefined);
      expect(await SheetPermission.qm.getBySheetId(sheet.id)).to.have.lengthOf(0);
    });

    it('keeps the sheets of a deleted board, without a board', async () => {
      const doomedBoard = await createBoard(project, users.manager, { name: 'Doomed board' });
      const sheet = await createSheet('manager', { name: 'Kept', boardId: doomedBoard.id });

      const response = await api.manager.delete(`/boards/${doomedBoard.id}`);

      expect(response.status, JSON.stringify(response.body)).to.equal(200);

      const kept = await Sheet.qm.getOneById(sheet.id);

      expect(kept).to.not.equal(undefined);
      expect(kept.boardId).to.equal(null);
    });

    it('removes the grants of a deleted user and clears their ownership', async () => {
      const { user: doomedUser } = await createUser({
        role: User.Roles.BOARD_USER,
        name: 'Doomed user',
      });

      await addBoardMember(board, doomedUser);

      const sheet = await createSheet('owner', { name: 'Orphan' });

      await SheetPermission.qm.createOne({
        sheetId: sheet.id,
        userId: doomedUser.id,
        canRead: true,
      });

      const owned = await Sheet.qm.createOne({
        projectId: project.id,
        position: 65536,
        name: 'Owned by the doomed',
        ownerUserId: doomedUser.id,
        createdById: doomedUser.id,
        updatedById: doomedUser.id,
      });

      const response = await api.admin.delete(`/users/${doomedUser.id}`);

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(await SheetPermission.qm.getByUserId(doomedUser.id)).to.have.lengthOf(0);

      const orphan = await Sheet.qm.getOneById(owned.id);

      expect(orphan).to.include({
        ownerUserId: null,
        createdById: null,
        updatedById: null,
      });
    });
  });
});
