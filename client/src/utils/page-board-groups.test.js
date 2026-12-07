/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { groupRootIdsByBoard, resolveRootDropIndex } from './page-board-groups';

describe('groupRootIdsByBoard', () => {
  const boardNameById = { b1: 'Ward Council', b2: 'Sacrament Meeting' };

  test('groups by board name and puts General last', () => {
    const groups = groupRootIdsByBoard(
      ['p1', 'p2', 'p3', 'p4'],
      { p1: 'b1', p3: 'b2', p4: 'b1' },
      boardNameById,
    );

    expect(groups).toEqual([
      { key: 'b2', name: 'Sacrament Meeting', rootIds: ['p3'] },
      { key: 'b1', name: 'Ward Council', rootIds: ['p1', 'p4'] },
      { key: null, name: null, rootIds: ['p2'] },
    ]);
  });

  test('puts everything under General when boards are absent or unknown', () => {
    expect(groupRootIdsByBoard(['p1', 'p2'], {}, {})).toEqual([
      { key: null, name: null, rootIds: ['p1', 'p2'] },
    ]);

    expect(groupRootIdsByBoard(['p1'], { p1: 'gone' }, boardNameById)).toEqual([
      { key: null, name: null, rootIds: ['p1'] },
    ]);
  });

  test('returns no groups without pages', () => {
    expect(groupRootIdsByBoard([], {}, {})).toEqual([]);
  });
});

describe('resolveRootDropIndex', () => {
  // Display (grouped): a1 a2 | b1 b2; position order: a1 b1 a2 b2
  const base = {
    positionRootIds: ['a1', 'b1', 'a2', 'b2'],
    groupKeyById: { a1: 'a', a2: 'a', b1: 'b', b2: 'b' },
  };

  test('places after the neighbor above of the same group', () => {
    expect(
      resolveRootDropIndex({
        ...base,
        positionRootIds: ['a1', 'b1', 'b2'],
        displayRootIds: ['a1', 'b1', 'b2'],
        displayIndex: 1,
        movedGroupKey: 'a',
      }),
    ).toBe(1);
  });

  test('places before the neighbor below of the same group', () => {
    expect(
      resolveRootDropIndex({
        ...base,
        positionRootIds: ['a1', 'b1', 'a2'],
        displayRootIds: ['a1', 'a2', 'b1'],
        displayIndex: 0,
        movedGroupKey: 'a',
      }),
    ).toBe(0);
  });

  test('rejects a drop between pages of other groups', () => {
    expect(
      resolveRootDropIndex({
        ...base,
        positionRootIds: ['a1', 'b1', 'b2'],
        displayRootIds: ['a1', 'b1', 'b2'],
        displayIndex: 2,
        movedGroupKey: 'c',
      }),
    ).toBeNull();
  });
});
