// Constants read browser globals at import time.
global.window = global.window || {};
global.navigator = global.navigator || { platform: '' };

jest.mock('../assets/images/deleted-user.png', () => 'deleted-user.png');

const { default: orm } = require('../orm');
const { default: ActionTypes } = require('../constants/ActionTypes');

const reduce = (session, action) => {
  orm.getModelClasses().forEach((modelClass) => {
    if (typeof modelClass.reducer === 'function') {
      modelClass.reducer(action, session[modelClass.modelName], session);
    }
  });
};

const createSession = () => {
  const session = orm.session(orm.getEmptyState());

  session.User.upsert({ id: '1', role: 'boardUser', name: 'Me' });
  session.User.upsert({ id: '2', role: 'boardUser', name: 'Other' });
  session.Project.upsert({ id: '10', name: 'Project' });

  reduce(session, {
    type: ActionTypes.PAGES_FETCH__SUCCESS,
    payload: {
      pages: [
        { id: '100', projectId: '10', parentId: null, position: 1, name: 'Root' },
        { id: '101', projectId: '10', parentId: '100', position: 1, name: 'Child' },
        { id: '102', projectId: '10', parentId: '101', position: 1, name: 'Grandchild' },
      ],
      pageMemberships: [{ id: '500', pageId: '100', userId: '1', role: 'viewer' }],
      projects: [],
      projectManagers: [],
      users: [],
    },
  });

  return session;
};

describe('Page model', () => {
  test('resolves the role from the root membership', () => {
    const session = createSession();
    const me = session.User.withId('1');
    const other = session.User.withId('2');

    expect(session.Page.withId('102').getRoleForUser(me)).toBe('viewer');
    expect(session.Page.withId('102').getRoleForUser(other)).toBe(null);
    expect(session.Page.withId('102').isDescendantOf('100')).toBe(true);
  });

  test('project managers and admins are editors', () => {
    const session = createSession();

    session.ProjectManager.upsert({ id: '900', projectId: '10', userId: '2' });
    expect(session.Page.withId('101').getRoleForUser(session.User.withId('2'))).toBe('editor');

    session.User.withId('1').update({ role: 'admin' });
    expect(session.Page.withId('101').getRoleForUser(session.User.withId('1'))).toBe('editor');
  });

  test('applies partial updates and drops memberships of a nested root', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.PAGE_UPDATE_HANDLE,
      payload: { page: { id: '101', position: 5 } },
    });

    expect(session.Page.withId('101').name).toBe('Child');
    expect(session.Page.withId('101').position).toBe(5);

    reduce(session, {
      type: ActionTypes.PAGE_UPDATE_HANDLE,
      payload: { page: { id: '100', parentId: '999' } },
    });

    expect(session.PageMembership.all().count()).toBe(0);
  });

  test('deletes descendants and removes pages of a deleted project', () => {
    let session = createSession();

    reduce(session, { type: ActionTypes.PAGE_DELETE_HANDLE, payload: { page: { id: '101' } } });
    expect(
      session.Page.all()
        .toRefArray()
        .map(({ id }) => id),
    ).toEqual(['100']);

    session = createSession();

    reduce(session, {
      type: ActionTypes.PROJECT_DELETE_HANDLE,
      payload: { project: { id: '10' } },
    });

    expect(session.Page.all().count()).toBe(0);
    expect(session.PageMembership.all().count()).toBe(0);
  });
});
