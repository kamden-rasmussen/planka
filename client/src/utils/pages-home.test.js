import {
  filterHomeGroups,
  GENERAL_BOARD,
  getHomeFilterPath,
  getProjectColor,
  getProjectInitial,
  groupRootPagesByBoard,
} from './pages-home';

const boards = [
  { id: '1', name: 'Sacrament', position: 1 },
  { id: '2', name: 'Callings', position: 2 },
  { id: '3', name: 'Empty', position: 3 },
];

describe('groupRootPagesByBoard', () => {
  it('groups pages by board in board order and keeps the page order', () => {
    const pages = [
      { id: 'a', boardId: '2' },
      { id: 'b', boardId: '1' },
      { id: 'c', boardId: '2' },
    ];

    expect(groupRootPagesByBoard(pages, boards)).toEqual({
      boards: [
        { id: '1', name: 'Sacrament', pageIds: ['b'] },
        { id: '2', name: 'Callings', pageIds: ['a', 'c'] },
      ],
      generalPageIds: [],
    });
  });

  it('puts pages without a board, or with an unknown one, under general', () => {
    const pages = [
      { id: 'a', boardId: null },
      { id: 'b' },
      { id: 'c', boardId: '99' },
      { id: 'd', boardId: '1' },
    ];

    const result = groupRootPagesByBoard(pages, boards);

    expect(result.generalPageIds).toEqual(['a', 'b', 'c']);
    expect(result.boards).toEqual([{ id: '1', name: 'Sacrament', pageIds: ['d'] }]);
  });

  it('handles no pages and no boards', () => {
    expect(groupRootPagesByBoard([], boards)).toEqual({ boards: [], generalPageIds: [] });
    expect(groupRootPagesByBoard([{ id: 'a', boardId: '1' }], [])).toEqual({
      boards: [],
      generalPageIds: ['a'],
    });
  });
});

describe('project helpers', () => {
  it('gives the same color to the same project', () => {
    expect(getProjectColor('123')).toBe(getProjectColor('123'));
    expect(getProjectColor('123')).toMatch(/^#[0-9a-f]{6}$/);
    expect(getProjectColor(undefined)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('uses the first letter of the name', () => {
    expect(getProjectInitial('  bishopric')).toBe('B');
    expect(getProjectInitial('')).toBe('?');
    expect(getProjectInitial(null)).toBe('?');
  });
});

describe('home filters', () => {
  const groups = [
    {
      projectId: 'p1',
      boardGroups: [
        { id: 'b1', pageIds: ['a'] },
        { id: 'b2', pageIds: ['b'] },
      ],
      generalPageIds: ['c'],
    },
    { projectId: 'p2', boardGroups: [], generalPageIds: ['d'] },
  ];

  it('builds the path of a project or board', () => {
    expect(getHomeFilterPath('/pages', 'p1')).toBe('/pages?project=p1');
    expect(getHomeFilterPath('/pages', 'p1', 'b1')).toBe('/pages?project=p1&board=b1');
    expect(getHomeFilterPath('/sheets', 'p1', null)).toBe('/sheets?project=p1&board=general');
  });

  it('narrows the groups to a project and a board', () => {
    expect(filterHomeGroups(groups, null, null, 'generalPageIds')).toBe(groups);
    expect(filterHomeGroups(groups, 'p2', undefined, 'generalPageIds')).toEqual([groups[1]]);

    expect(filterHomeGroups(groups, 'p1', 'b2', 'generalPageIds')).toEqual([
      { projectId: 'p1', boardGroups: [{ id: 'b2', pageIds: ['b'] }], generalPageIds: [] },
    ]);

    expect(filterHomeGroups(groups, 'p1', GENERAL_BOARD, 'generalPageIds')).toEqual([
      { projectId: 'p1', boardGroups: [], generalPageIds: ['c'] },
    ]);
  });
});
