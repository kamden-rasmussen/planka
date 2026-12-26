const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Board members can read pages setting (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let board;
  let board2;
  let root;
  let sub;
  let membership;

  // Captures the messages sent to users instead of the sockets
  let sent = [];
  let originalBroadcast;

  const eventsFor = (userId) =>
    _.flatMap(
      sent.filter((entry) => entry.userIds.includes(userId)),
      (entry) => entry.messages.map(({ event, data }) => `${event}:${data.item.id}`),
    );

  const setSetting = (as, value) =>
    api[as].patch('/config', {
      boardMembersCanReadPages: value,
    });

  // These tests are about the instance setting alone: board members editing is off (see
  // page-board-write.test.js)
  const createPage = async (values) => {
    const response = await api.manager.post(`/projects/${project.id}/pages`, {
      position: 65536,
      boardMembersCanWrite: false,
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const listIds = async (as) => {
    const response = await api[as].get('/pages');

    expect(response.status).to.equal(200);

    return response.body.items.map((item) => item.id);
  };

  const getPermissions = async (pageId, user) =>
    sails.helpers.pages.getPermissions.with({
      user,
      page: await Page.qm.getOneById(pageId),
    });

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['manager', User.Roles.PROJECT_OWNER],
      ['member', User.Roles.BOARD_USER],
      ['stranger', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: `setting-${key}` });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'Setting project' });
    board = await createBoard(project, users.manager, { name: 'Setting board' });
    board2 = await createBoard(project, users.manager, { name: 'Setting board 2' });

    root = await createPage({ name: 'Filed root', boardId: board.id });
    sub = await createPage({ name: 'Filed sub', parentId: root.id });

    originalBroadcast = sails.helpers.pages.broadcast;
    sails.helpers.pages.broadcast = {
      with: async (values) => {
        sent.push(values);
      },
    };
  });

  after(async () => {
    sails.helpers.pages.broadcast = originalBroadcast;
    await Config.qm.updateOneMain({ boardMembersCanReadPages: false });
  });

  beforeEach(() => {
    sent = [];
  });

  it('is off by default, so board membership gives no access', async () => {
    const config = await Config.qm.getOneMain();
    expect(config.boardMembersCanReadPages).to.equal(false);

    membership = await addBoardMember(board, users.member);

    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(404);
    expect(await listIds('member')).to.not.include(root.id);
  });

  it('does not let a non-admin change the setting', async () => {
    const response = await setSetting('manager', true);

    expect(response.status).to.be.oneOf([403, 404]);
    expect((await Config.qm.getOneMain()).boardMembersCanReadPages).to.equal(false);
  });

  it('lets an admin turn it on, and fans out the gained pages to board members', async () => {
    const response = await setSetting('admin', true);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(response.body.item.boardMembersCanReadPages).to.equal(true);

    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageCreate:${root.id}`,
      `pageCreate:${sub.id}`,
    ]);
    expect(eventsFor(users.stranger.id)).to.deep.equal([]);
  });

  it('gives board members read access to the page and its sub-pages, listed', async () => {
    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(200);
    expect((await api.member.get(`/pages/${sub.id}`)).status).to.equal(200);

    const response = await api.member.get('/pages');

    expect(response.body.included.boardMembersCanReadPages).to.equal(true);
    expect(response.body.items.map((item) => item.id)).to.include.members([root.id, sub.id]);

    expect((await api.stranger.get(`/pages/${root.id}`)).status).to.equal(404);
    expect(await listIds('stranger')).to.not.include(root.id);
  });

  it('gives read only, no write, delete or sharing', async () => {
    expect((await api.member.patch(`/pages/${root.id}`, { name: 'Hacked' })).status).to.be.oneOf([
      403, 404,
    ]);
    expect((await api.member.patch(`/pages/${sub.id}`, { name: 'Hacked' })).status).to.be.oneOf([
      403, 404,
    ]);
    expect((await api.member.delete(`/pages/${sub.id}`)).status).to.be.oneOf([403, 404]);
    expect((await api.member.get(`/pages/${root.id}/shareable-users`)).status).to.equal(403);

    const { canRead, canWrite, canDelete, canManage } = await getPermissions(sub.id, users.member);

    expect({ canRead, canWrite, canDelete, canManage }).to.deep.equal({
      canRead: true,
      canWrite: false,
      canDelete: false,
      canManage: false,
    });
  });

  it('combines with other grants', async () => {
    await PagePermission.qm.createOne({
      pageId: root.id,
      userId: users.member.id,
      canRead: true,
      canWrite: true,
      canDelete: false,
      isAdmin: false,
    });

    const permissions = await getPermissions(sub.id, users.member);

    expect(permissions.canWrite).to.equal(true);

    await PagePermission.qm.delete({ pageId: root.id, userId: users.member.id });

    expect((await getPermissions(sub.id, users.member)).canWrite).to.equal(false);
  });

  it('fans out when a board membership is removed and added while on', async () => {
    const response = await api.manager.delete(`/board-memberships/${membership.id}`);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageDelete:${sub.id}`,
      `pageDelete:${root.id}`,
    ]);
    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(404);

    sent = [];

    const created = await api.manager.post(`/boards/${board.id}/board-memberships`, {
      userId: users.member.id,
      role: BoardMembership.Roles.VIEWER,
    });

    expect(created.status, JSON.stringify(created.body)).to.equal(200);
    membership = created.body.item;

    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageCreate:${root.id}`,
      `pageCreate:${sub.id}`,
    ]);
    expect((await api.member.get(`/pages/${sub.id}`)).status).to.equal(200);
  });

  it('fans out when the page is moved to another board and back', async () => {
    let response = await api.manager.patch(`/pages/${root.id}`, { boardId: board2.id });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageDelete:${sub.id}`,
      `pageDelete:${root.id}`,
    ]);
    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(404);

    sent = [];

    response = await api.manager.patch(`/pages/${root.id}`, { boardId: board.id });

    expect(response.status).to.equal(200);
    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageCreate:${root.id}`,
      `pageCreate:${sub.id}`,
    ]);
    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(200);
  });

  it('lets an admin turn it off again, and fans out the lost pages', async () => {
    const response = await setSetting('admin', false);

    expect(response.status).to.equal(200);
    expect(eventsFor(users.member.id)).to.deep.equal([
      `pageDelete:${sub.id}`,
      `pageDelete:${root.id}`,
    ]);

    expect((await api.member.get(`/pages/${root.id}`)).status).to.equal(404);
    expect(await listIds('member')).to.not.include(root.id);
  });

  it('does not fan out membership changes while off', async () => {
    sent = [];

    await api.manager.delete(`/board-memberships/${membership.id}`);

    expect(sent).to.deep.equal([]);
  });
});
