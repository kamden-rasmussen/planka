import { getProjectColor, getProjectInitial, groupRootPagesByBoard } from './pages-home';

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
