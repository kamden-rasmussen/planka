const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Card references (controllers)', () => {
  const api = {};
  let project;
  let otherProject;

  const createCard = async (board, name, listType = List.Types.ACTIVE) => {
    const list = await List.qm.createOne({
      boardId: board.id,
      type: listType,
      position: 65536,
      name: 'To Do',
    });

    return Card.qm.createOne({
      boardId: board.id,
      listId: list.id,
      type: Card.Types.PROJECT,
      position: 65536,
      name,
      listChangedAt: new Date().toISOString(),
    });
  };

  const search = async (as, query) => {
    const response = await api[as].get(`/card-references?${new URLSearchParams(query)}`);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.items.map(({ name }) => name);
  };

  before(async () => {
    const users = {};

    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'member', 'stranger']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role: User.Roles.BOARD_USER, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'References project' });
    otherProject = await createProject(users.manager, { name: 'Other references project' });

    const board = await createBoard(project, users.manager, { name: 'Visible' });
    const hiddenBoard = await createBoard(project, users.manager, { name: 'Not shared' });
    const otherBoard = await createBoard(otherProject, users.manager, { name: 'Elsewhere' });

    await addBoardMember(board, users.member);
    await addBoardMember(otherBoard, users.member);

    await createCard(board, 'Zebra alpha');
    await createCard(hiddenBoard, 'Zebra hidden');
    await createCard(otherBoard, 'Zebra elsewhere');
    await createCard(board, 'Zebra trashed', List.Types.TRASH);
  });

  it('returns only cards of readable boards, without the trash', async () => {
    const names = await search('member', { search: 'zebra' });

    expect(names).to.have.members(['Zebra alpha', 'Zebra elsewhere']);
  });

  it('puts the cards of the given project first', async () => {
    const names = await search('member', { search: 'zebra', projectId: project.id });

    expect(names).to.deep.equal(['Zebra alpha', 'Zebra elsewhere']);
  });

  it('shows every board of a managed project', async () => {
    const names = await search('manager', { search: 'zebra hid' });

    expect(names).to.deep.equal(['Zebra hidden']);
  });

  it('returns nothing to a user without boards', async () => {
    expect(await search('stranger', { search: 'zebra' })).to.deep.equal([]);
  });
});
