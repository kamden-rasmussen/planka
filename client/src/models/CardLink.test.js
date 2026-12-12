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

const link = (id, cardId, target, name = 'Agenda') => ({
  id,
  cardId,
  pageId: target.startsWith('p') ? target : null,
  sheetId: target.startsWith('s') ? target : null,
  target: { name, path: [] },
});

const createSession = () => {
  const session = orm.session(orm.getEmptyState());

  reduce(session, {
    type: ActionTypes.CARD_LINKS_LOAD,
    payload: {
      cardIds: ['c1', 'c2'],
      cardLinks: [link('1', 'c1', 'p1'), link('2', 'c1', 's1', 'Tracker'), link('3', 'c2', 'p1')],
    },
  });

  return session;
};

describe('CardLink model', () => {
  test('a load replaces the links of the loaded cards only', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.CARD_LINKS_LOAD,
      payload: {
        cardIds: ['c1'],
        cardLinks: [link('4', 'c1', 'p2')],
      },
    });

    expect(
      session.CardLink.all()
        .toRefArray()
        .map(({ id }) => id)
        .sort(),
    ).toEqual(['3', '4']);
  });

  test('a created link replaces its local copy', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.CARD_LINK_CREATE,
      payload: { cardLink: link('local:1', 'c2', 's1', 'Tracker') },
    });

    reduce(session, {
      type: ActionTypes.CARD_LINK_CREATE__SUCCESS,
      payload: { localId: 'local:1', cardLink: link('5', 'c2', 's1', 'Tracker') },
    });

    expect(session.CardLink.idExists('local:1')).toBe(false);
    expect(session.CardLink.withId('5').cardId).toBe('c2');
  });

  test('a failed unlink restores the link', () => {
    const session = createSession();
    const cardLink = session.CardLink.withId('1').ref;

    reduce(session, { type: ActionTypes.CARD_LINK_DELETE, payload: { id: '1' } });
    expect(session.CardLink.idExists('1')).toBe(false);

    reduce(session, { type: ActionTypes.CARD_LINK_DELETE__FAILURE, payload: { cardLink } });
    expect(session.CardLink.idExists('1')).toBe(true);
  });

  test('renaming or deleting a page updates its links', () => {
    const session = createSession();

    reduce(session, {
      type: ActionTypes.PAGE_UPDATE_HANDLE,
      payload: { page: { id: 'p1', name: 'Sacrament agenda' } },
    });

    expect(session.CardLink.withId('1').target.name).toBe('Sacrament agenda');
    expect(session.CardLink.withId('3').target.name).toBe('Sacrament agenda');
    expect(session.CardLink.withId('2').target.name).toBe('Tracker');

    reduce(session, { type: ActionTypes.PAGE_DELETE_HANDLE, payload: { page: { id: 'p1' } } });

    expect(
      session.CardLink.all()
        .toRefArray()
        .map(({ id }) => id),
    ).toEqual(['2']);
  });
});
