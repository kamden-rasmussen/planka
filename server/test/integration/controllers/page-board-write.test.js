const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Board members can edit pages (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let board;
  let otherBoard;

  const createPage = async (values) => {
    const response = await api.owner.post(`/projects/${project.id}/pages`, {
      position: 65536,
      name: 'P',
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'owner', 'member', 'lateMember', 'otherBoardMember']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role: User.Roles.BOARD_USER, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'Board write project' });
    board = await createBoard(project, users.manager);
    otherBoard = await createBoard(project, users.manager);

    // eslint-disable-next-line no-restricted-syntax
    for (const [key, targetBoard] of [
      ['owner', board],
      ['member', board],
      ['otherBoardMember', otherBoard],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      await addBoardMember(targetBoard, users[key]);
    }
  });

  it('is on by default for a root page filed under a board, off without one', async () => {
    expect((await createPage({ boardId: board.id })).boardMembersCanWrite).to.equal(true);
    expect((await createPage({})).boardMembersCanWrite).to.equal(false);
    expect(
      (await createPage({ boardId: board.id, boardMembersCanWrite: false })).boardMembersCanWrite,
    ).to.equal(false);
  });

  describe('a page filed under the board', () => {
    let page;
    let child;

    before(async () => {
      page = await createPage({ boardId: board.id, name: 'Shared with the board' });
      child = await createPage({ parentId: page.id, name: 'Child' });
    });

    it('lets a board member read, comment and write, on the subtree too', async () => {
      // eslint-disable-next-line no-restricted-syntax
      for (const target of [page, child]) {
        // eslint-disable-next-line no-await-in-loop
        const permissions = await sails.helpers.pages.getPermissions.with({
          page: target,
          user: users.member,
        });

        expect(permissions).to.include({
          canRead: true,
          canComment: true,
          canWrite: true,
          canDelete: false,
          canManage: false,
        });
      }

      const response = await api.member.patch(`/pages/${page.id}`, { name: 'Renamed' });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(
        (await api.member.post(`/pages/${page.id}/comments`, { body: 'hi', anchor: {} })).status,
      ).to.equal(200);
    });

    it('does not let a board member delete or manage', async () => {
      expect((await api.member.delete(`/pages/${page.id}`)).status).to.equal(403);
      expect(
        (await api.member.post(`/pages/${page.id}/permissions`, { userId: users.manager.id }))
          .status,
      ).to.equal(403);
      expect(
        (await api.member.patch(`/pages/${page.id}`, { boardMembersCanWrite: false })).status,
      ).to.equal(403);
    });

    it('lists the page for a member and hides it from other boards', async () => {
      const mine = await api.member.get('/pages');

      expect(mine.body.items.map(({ id }) => id)).to.include.members([page.id, child.id]);
      expect(mine.body.included.memberBoardIds).to.include(board.id);

      const other = await api.otherBoardMember.get('/pages');

      expect(other.body.items.map(({ id }) => id)).to.not.include(page.id);
      expect((await api.otherBoardMember.get(`/pages/${page.id}`)).status).to.equal(404);
    });

    it('reaches a user who joins the board later, and stops for one who leaves', async () => {
      expect((await api.lateMember.get(`/pages/${page.id}`)).status).to.equal(404);

      const membership = await addBoardMember(board, users.lateMember);

      expect((await api.lateMember.get(`/pages/${page.id}`)).status).to.equal(200);
      expect(
        (await api.lateMember.patch(`/pages/${page.id}`, { name: 'By late member' })).status,
      ).to.equal(200);

      await BoardMembership.qm.deleteOne(membership.id);

      expect((await api.lateMember.get(`/pages/${page.id}`)).status).to.equal(404);
    });

    it('is switched by a manager of the page, only on a root page', async () => {
      expect(
        (await api.owner.patch(`/pages/${child.id}`, { boardMembersCanWrite: true })).status,
      ).to.equal(422);

      const off = await api.owner.patch(`/pages/${page.id}`, { boardMembersCanWrite: false });

      expect(off.status, JSON.stringify(off.body)).to.equal(200);
      expect(off.body.item.boardMembersCanWrite).to.equal(false);
      expect((await api.member.get(`/pages/${page.id}`)).status).to.equal(404);
      expect((await api.member.get(`/pages/${child.id}`)).status).to.equal(404);

      const on = await api.owner.patch(`/pages/${page.id}`, { boardMembersCanWrite: true });

      expect(on.body.item.boardMembersCanWrite).to.equal(true);
      expect((await api.member.get(`/pages/${page.id}`)).status).to.equal(200);
    });
  });
});
