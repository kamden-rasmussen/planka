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
        {
          id: '100',
          projectId: '10',
          parentId: null,
          position: 1,
          name: 'Root',
          ownerUserId: '3',
        },
        {
          id: '101',
          projectId: '10',
          parentId: '100',
          position: 1,
          name: 'Child',
          ownerUserId: '3',
        },
        {
          id: '102',
          projectId: '10',
          parentId: '101',
          position: 1,
          name: 'Grandchild',
          ownerUserId: '2',
        },
      ],
      pagePermissions: [
        { id: '500', pageId: '100', userId: '1', canRead: true },
        { id: '501', pageId: '101', userId: '1', canWrite: true, canRead: true },
      ],
      projects: [],
      projectManagers: [],
      users: [],
    },
  });

  return session;
};

describe('Page model', () => {
  test('resolves the permissions from the grants and owners of the path', () => {
    const session = createSession();
    const me = session.User.withId('1');
    const other = session.User.withId('2');

    expect(session.Page.withId('100').getPermissionsForUser(me)).toEqual({
      canRead: true,
      canComment: false,
      canWrite: false,
      canDelete: false,
      canManage: false,
      isOwner: false,
    });

    expect(session.Page.withId('102').getPermissionsForUser(me)).toEqual({
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: false,
      canManage: false,
      isOwner: false,
    });

    expect(session.Page.withId('102').getPermissionsForUser(other).isOwner).toBe(true);
    expect(session.Page.withId('101').getPermissionsForUser(other).canRead).toBe(false);
    expect(session.Page.withId('102').isDescendantOf('100')).toBe(true);
  });

  test('project managers and admins have every right', () => {
    const session = createSession();
    const all = {
      canRead: true,
      canComment: true,
      canWrite: true,
      canDelete: true,
      canManage: true,
      isOwner: false,
    };

    session.ProjectManager.upsert({ id: '900', projectId: '10', userId: '2' });
    expect(session.Page.withId('101').getPermissionsForUser(session.User.withId('2'))).toEqual(all);

    session.User.withId('1').update({ role: 'admin' });
    expect(session.Page.withId('101').getPermissionsForUser(session.User.withId('1'))).toEqual(all);
  });

  test('applies partial updates', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.PAGE_UPDATE_HANDLE,
      payload: { page: { id: '101', position: 5 } },
    });

    expect(session.Page.withId('101').name).toBe('Child');
    expect(session.Page.withId('101').position).toBe(5);
  });

  test('deletes descendants and removes pages of a deleted project', () => {
    let session = createSession();

    reduce(session, { type: ActionTypes.PAGE_DELETE_HANDLE, payload: { page: { id: '101' } } });
    expect(
      session.Page.all()
        .toRefArray()
        .map(({ id }) => id),
    ).toEqual(['100']);

    expect(
      session.PagePermission.all()
        .toRefArray()
        .map(({ id }) => id),
    ).toEqual(['500']);

    session = createSession();

    reduce(session, {
      type: ActionTypes.PROJECT_DELETE_HANDLE,
      payload: { project: { id: '10' } },
    });

    expect(session.Page.all().count()).toBe(0);
    expect(session.PagePermission.all().count()).toBe(0);
  });

  test('keeps the board of the pages and upserts the fetched boards', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.PAGES_FETCH__SUCCESS,
      payload: {
        pages: [
          { id: '100', projectId: '10', parentId: null, position: 1, name: 'Root', boardId: '7' },
        ],
        boards: [{ id: '7', projectId: '10', position: 1, name: 'Sacrament' }],
      },
    });

    expect(session.Page.withId('100').boardId).toBe('7');
    expect(session.Board.withId('7').name).toBe('Sacrament');

    reduce(session, {
      type: ActionTypes.PAGE_UPDATE_HANDLE,
      payload: { page: { id: '100', boardId: null } },
    });

    expect(session.Page.withId('100').boardId).toBe(null);
  });
});
