const supertest = require('supertest');

let counter = 0;

const createUser = async ({ role = User.Roles.BOARD_USER, name } = {}) => {
  counter += 1;

  const user = await User.qm.createOne({
    role,
    email: `user${counter}-${Date.now()}@test.test`,
    password: 'not-used',
    name: name || `User ${counter}`,
  });

  const { token: accessToken } = sails.helpers.utils.createJwtToken(user.id);

  await Session.qm.createOne({
    accessToken,
    userId: user.id,
    remoteAddress: '127.0.0.1',
    userAgent: 'mocha',
  });

  return {
    user,
    accessToken,
  };
};

const createProject = async (managerUser, { name = 'Project' } = {}) => {
  const { project } = await Project.qm.createOne({ name }, { user: managerUser });

  return project;
};

// Creates a board in the project with the given user as its (editor) member
const createBoard = async (project, memberUser, { name = 'Board' } = {}) => {
  const { board } = await Board.qm.createOne(
    {
      name,
      position: 65536,
      projectId: project.id,
    },
    { user: memberUser },
  );

  return board;
};

const addBoardMember = (board, user, role = BoardMembership.Roles.VIEWER) =>
  BoardMembership.qm.createOne({
    role,
    projectId: board.projectId,
    boardId: board.id,
    userId: user.id,
  });

// Returns a tiny client bound to the user's access token: api.get(url), api.post(url, body), ...
const makeApi = (accessToken) => {
  const request = () => supertest(sails.hooks.http.app);
  const authorize = (test) => test.set('Authorization', `Bearer ${accessToken}`);

  return {
    get: (url) => authorize(request().get(`/api${url}`)),
    post: (url, body = {}) => authorize(request().post(`/api${url}`)).send(body),
    patch: (url, body = {}) => authorize(request().patch(`/api${url}`)).send(body),
    put: (url, body = {}) => authorize(request().put(`/api${url}`)).send(body),
    delete: (url) => authorize(request().delete(`/api${url}`)),
  };
};

module.exports = {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
};
