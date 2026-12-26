const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Board members can edit sheets (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let board;
  let otherBoard;

  const createSheet = async (values) => {
    const response = await api.owner.post(`/projects/${project.id}/sheets`, {
      position: 65536,
      name: 'S',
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

    project = await createProject(users.manager, { name: 'Sheet board write project' });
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

  it('is on by default for a sheet filed under a board, off without one', async () => {
    expect((await createSheet({ boardId: board.id })).boardMembersCanWrite).to.equal(true);
    expect((await createSheet({})).boardMembersCanWrite).to.equal(false);
    expect(
      (await createSheet({ boardId: board.id, boardMembersCanWrite: false })).boardMembersCanWrite,
    ).to.equal(false);
  });

  describe('a sheet filed under the board', () => {
    let sheet;
    let tab;

    before(async () => {
      sheet = await createSheet({ boardId: board.id, name: 'Shared with the board' });
      tab = await createSheet({ parentId: sheet.id, isTab: true, name: 'Tab' });
    });

    it('lets a board member read and write, on its tabs too, but not delete or manage', async () => {
      // eslint-disable-next-line no-restricted-syntax
      for (const target of [sheet, tab]) {
        // eslint-disable-next-line no-await-in-loop
        const permissions = await sails.helpers.sheets.getPermissions.with({
          sheet: target,
          user: users.member,
        });

        expect(permissions).to.include({
          canRead: true,
          canWrite: true,
          canDelete: false,
          canManage: false,
        });
      }

      const response = await api.member.patch(`/sheets/${sheet.id}`, { name: 'Renamed' });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect((await api.member.delete(`/sheets/${sheet.id}`)).status).to.equal(403);
      expect(
        (await api.member.patch(`/sheets/${sheet.id}`, { boardMembersCanWrite: false })).status,
      ).to.equal(403);
    });

    it('lists the sheet for a member and hides it from other boards', async () => {
      const mine = await api.member.get('/sheets');

      expect(mine.body.items.map(({ id }) => id)).to.include.members([sheet.id, tab.id]);
      expect(mine.body.included.memberBoardIds).to.include(board.id);
      expect(mine.body.included.boardMembers[board.id]).to.include(users.member.id);

      expect((await api.otherBoardMember.get(`/sheets/${sheet.id}`)).status).to.equal(404);
    });

    it('reaches a user who joins the board later, and stops for one who leaves', async () => {
      expect((await api.lateMember.get(`/sheets/${sheet.id}`)).status).to.equal(404);

      const membership = await addBoardMember(board, users.lateMember);

      expect((await api.lateMember.get(`/sheets/${sheet.id}`)).status).to.equal(200);

      await BoardMembership.qm.deleteOne(membership.id);

      expect((await api.lateMember.get(`/sheets/${sheet.id}`)).status).to.equal(404);
    });

    it('is switched by a manager of the sheet, not on a tab', async () => {
      expect(
        (await api.owner.patch(`/sheets/${tab.id}`, { boardMembersCanWrite: true })).status,
      ).to.equal(422);

      const off = await api.owner.patch(`/sheets/${sheet.id}`, { boardMembersCanWrite: false });

      expect(off.status, JSON.stringify(off.body)).to.equal(200);
      expect(off.body.item.boardMembersCanWrite).to.equal(false);
      expect((await api.member.get(`/sheets/${sheet.id}`)).status).to.equal(404);

      const on = await api.owner.patch(`/sheets/${sheet.id}`, { boardMembersCanWrite: true });

      expect(on.body.item.boardMembersCanWrite).to.equal(true);
      expect((await api.member.get(`/sheets/${sheet.id}`)).status).to.equal(200);
    });
  });
});
