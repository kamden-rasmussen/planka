const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Page boards (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let otherProject;
  let board;
  let board2;
  let otherBoard;
  let hiddenBoard;

  const createPage = async (as, values, projectId = project.id) => {
    const response = await api[as].post(`/projects/${projectId}/pages`, {
      position: 65536,
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['manager', User.Roles.BOARD_USER],
      ['member', User.Roles.BOARD_USER],
      ['stranger', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'Boards project' });
    otherProject = await createProject(users.manager, { name: 'Other boards project' });

    board = await createBoard(project, users.manager, { name: 'Board 1' });
    board2 = await createBoard(project, users.manager, { name: 'Board 2' });
    hiddenBoard = await createBoard(project, users.manager, { name: 'Hidden' });
    otherBoard = await createBoard(otherProject, users.manager, { name: 'Elsewhere' });

    await addBoardMember(board, users.member);
    await addBoardMember(board2, users.member);
  });

  describe('create', () => {
    it('files a root page under a board of the project', async () => {
      const page = await createPage('manager', { name: 'Filed', boardId: board.id });

      expect(page.boardId).to.equal(board.id);
    });

    it('defaults to no board', async () => {
      const page = await createPage('manager', { name: 'No board' });

      expect(page.boardId).to.equal(null);
    });

    it('lets a board member create a page on a board', async () => {
      const page = await createPage('member', { name: 'Member page', boardId: board.id });

      expect(page.boardId).to.equal(board.id);
    });

    it('rejects a board of another project', async () => {
      const response = await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Wrong board',
        boardId: otherBoard.id,
      });

      expect(response.status).to.equal(422);
    });

    it('rejects an unknown board', async () => {
      const response = await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Unknown board',
        boardId: '1',
      });

      expect(response.status).to.equal(422);
    });

    it('rejects a board on a sub-page', async () => {
      const root = await createPage('manager', { name: 'Root' });

      const response = await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Sub',
        parentId: root.id,
        boardId: board.id,
      });

      expect(response.status).to.equal(422);
    });
  });

  describe('update', () => {
    let root;

    before(async () => {
      root = await createPage('manager', { name: 'Movable' });
    });

    it('moves a root page to a board and back', async () => {
      let response = await api.manager.patch(`/pages/${root.id}`, { boardId: board2.id });

      expect(response.status).to.equal(200);
      expect(response.body.item.boardId).to.equal(board2.id);

      response = await api.manager.patch(`/pages/${root.id}`, { boardId: null });

      expect(response.status).to.equal(200);
      expect(response.body.item.boardId).to.equal(null);
    });

    it('rejects a board of another project', async () => {
      const response = await api.manager.patch(`/pages/${root.id}`, { boardId: otherBoard.id });

      expect(response.status).to.equal(422);
    });

    it('requires managing the page', async () => {
      await PagePermission.qm.createOne({
        pageId: root.id,
        userId: users.member.id,
        canRead: true,
        canWrite: true,
      });

      const response = await api.member.patch(`/pages/${root.id}`, { boardId: board.id });

      expect(response.status).to.equal(403);

      // Plain edits are still allowed
      const edit = await api.member.patch(`/pages/${root.id}`, { name: 'Edited' });
      expect(edit.status).to.equal(200);
    });

    it('rejects a board on a sub-page', async () => {
      const sub = await createPage('manager', { name: 'Sub', parentId: root.id });

      const response = await api.manager.patch(`/pages/${sub.id}`, { boardId: board.id });

      expect(response.status).to.equal(422);
    });

    it('clears the board of a page that becomes a sub-page', async () => {
      const filed = await createPage('manager', { name: 'Filed', boardId: board.id });
      const target = await createPage('manager', { name: 'Target', boardId: board2.id });

      const response = await api.manager.patch(`/pages/${filed.id}`, { parentId: target.id });

      expect(response.status).to.equal(200);
      expect(response.body.item.boardId).to.equal(null);
      expect(response.body.item.parentId).to.equal(target.id);
    });

    it('rejects a board together with a move under another page', async () => {
      const target = await createPage('manager', { name: 'Target 2' });
      const page = await createPage('manager', { name: 'Moving' });

      const response = await api.manager.patch(`/pages/${page.id}`, {
        parentId: target.id,
        boardId: board.id,
      });

      expect(response.status).to.equal(422);
    });

    it('lets a page made root take a board', async () => {
      const parent = await createPage('manager', { name: 'Parent' });
      const sub = await createPage('manager', { name: 'Becomes root', parentId: parent.id });

      const response = await api.manager.patch(`/pages/${sub.id}`, {
        parentId: null,
        boardId: board.id,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({ parentId: null, boardId: board.id });
    });
  });

  describe('duplicate', () => {
    it('keeps the board of a root page, not of its sub-pages', async () => {
      const root = await createPage('manager', { name: 'Dup', boardId: board.id });
      const sub = await createPage('manager', { name: 'Dup sub', parentId: root.id });

      const response = await api.manager.post(`/pages/${root.id}/duplicate`);

      expect(response.status).to.equal(200);
      expect(response.body.item.boardId).to.equal(board.id);
      expect(response.body.included.pages).to.have.lengthOf(1);
      expect(response.body.included.pages[0].boardId).to.equal(null);

      const subResponse = await api.manager.post(`/pages/${sub.id}/duplicate`);
      expect(subResponse.body.item.boardId).to.equal(null);
    });
  });

  describe('index', () => {
    it('includes the boards of the pages and the boards the user can see', async () => {
      const page = await createPage('manager', { name: 'Listed', boardId: board.id });

      const response = await api.manager.get('/pages');

      expect(response.status).to.equal(200);

      const { items, included } = response.body;
      const boardIds = included.boards.map(({ id }) => id);

      expect(items.find(({ id }) => id === page.id).boardId).to.equal(board.id);
      expect(boardIds).to.include.members([board.id, board2.id, hiddenBoard.id, otherBoard.id]);
    });

    it('only includes the boards a member can see', async () => {
      const response = await api.member.get('/pages');

      expect(response.status).to.equal(200);

      const boardIds = response.body.included.boards.map(({ id }) => id);

      expect(boardIds).to.include.members([board.id, board2.id]);
      expect(boardIds).to.not.include(hiddenBoard.id);
      expect(boardIds).to.not.include(otherBoard.id);
    });

    it('lists a readable page filed under a board the reader cannot see, without that board', async () => {
      const page = await createPage('manager', { name: 'Shared', boardId: hiddenBoard.id });

      await PagePermission.qm.createOne({
        pageId: page.id,
        userId: users.stranger.id,
        canRead: true,
      });

      const response = await api.stranger.get('/pages');

      expect(response.status).to.equal(200);

      const { items, included } = response.body;

      expect(items.map(({ id }) => id)).to.include(page.id);
      expect(items.find(({ id }) => id === page.id).boardId).to.equal(hiddenBoard.id);
      expect(included.boards.map(({ id }) => id)).to.not.include(hiddenBoard.id);
    });
  });

  describe('permissions', () => {
    it('does not grant page access through board membership when board members cannot edit it', async () => {
      const page = await createPage('manager', {
        name: 'Private',
        boardId: board.id,
        boardMembersCanWrite: false,
      });

      const showResponse = await api.member.get(`/pages/${page.id}`);
      expect(showResponse.status).to.equal(404);

      const listResponse = await api.member.get('/pages');
      expect(listResponse.body.items.map(({ id }) => id)).to.not.include(page.id);
    });
  });

  describe('board delete', () => {
    it('keeps the pages, without a board', async () => {
      const doomed = await createBoard(project, users.manager, { name: 'Doomed' });
      const page = await createPage('manager', { name: 'Survivor', boardId: doomed.id });
      const sibling = await createPage('manager', { name: 'Unrelated', boardId: board.id });

      const response = await api.manager.delete(`/boards/${doomed.id}`);

      expect(response.status).to.equal(200);

      const survivor = await Page.qm.getOneById(page.id);
      const unrelated = await Page.qm.getOneById(sibling.id);

      expect(survivor.boardId).to.equal(null);
      expect(unrelated.boardId).to.equal(board.id);
    });
  });
});
