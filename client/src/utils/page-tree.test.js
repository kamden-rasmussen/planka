import {
  buildPageTree,
  flattenPageTree,
  getAncestorIds,
  getDescendantIds,
  isValidPageParent,
  resolvePageDrop,
} from './page-tree';

/*
 * a
 * ├─ a1
 * │  └─ a1x
 * └─ a2
 * b
 */
const PAGES = [
  { id: '2', parentId: null, position: 2 },
  { id: '1', parentId: null, position: 1 },
  { id: '12', parentId: '1', position: 2 },
  { id: '11', parentId: '1', position: 1 },
  { id: '111', parentId: '11', position: 1 },
  { id: '99', parentId: '404', position: 0.5 }, // orphan: parent not accessible
];

describe('buildPageTree', () => {
  test('orders roots and children by position, treats orphans as roots', () => {
    const tree = buildPageTree(PAGES);

    expect(tree.rootIds).toEqual(['99', '1', '2']);
    expect(tree.childIdsByParentId['1']).toEqual(['11', '12']);
    expect(tree.childIdsByParentId['11']).toEqual(['111']);
  });
});

describe('getDescendantIds / getAncestorIds', () => {
  const tree = buildPageTree(PAGES);

  test('descendants', () => {
    expect([...getDescendantIds(tree, '1')].sort()).toEqual(['11', '111', '12']);
    expect(getDescendantIds(tree, '2').size).toBe(0);
  });

  test('ancestors', () => {
    expect(getAncestorIds(tree, '111')).toEqual(['1', '11']);
    expect(getAncestorIds(tree, '1')).toEqual([]);
  });

  test('valid parent', () => {
    expect(isValidPageParent(tree, '1', '111')).toBe(false);
    expect(isValidPageParent(tree, '1', '1')).toBe(false);
    expect(isValidPageParent(tree, '11', '2')).toBe(true);
    expect(isValidPageParent(tree, '11', null)).toBe(true);
  });
});

describe('flattenPageTree', () => {
  const tree = buildPageTree(PAGES);

  test('only lists children of expanded pages', () => {
    const items = flattenPageTree(tree, new Set(['1']));

    expect(items.map(({ id, depth }) => [id, depth])).toEqual([
      ['99', 0],
      ['1', 0],
      ['11', 1],
      ['12', 1],
      ['2', 0],
    ]);

    expect(items.find(({ id }) => id === '11').hasChildren).toBe(true);
  });

  test('hides the subtree of the collapsed page', () => {
    const items = flattenPageTree(tree, new Set(['1', '11']), '1');
    expect(items.map(({ id }) => id)).toEqual(['99', '1', '2']);
  });
});

describe('resolvePageDrop', () => {
  const tree = buildPageTree(PAGES.filter(({ id }) => id !== '99'));
  const items = flattenPageTree(tree, new Set(['1'])); // 1, 11, 12, 2

  test('reorders among siblings', () => {
    // move 12 above 11
    expect(resolvePageDrop(items, 2, 1)).toEqual({ id: '12', parentId: '1', index: 0 });
  });

  test('takes the parent of the row below', () => {
    // move 2 between 1 and 11 -> first child of 1
    expect(resolvePageDrop(items, 3, 1)).toEqual({ id: '2', parentId: '1', index: 0 });
  });

  test('moves a child out to the root level', () => {
    // move 11 to the top
    expect(resolvePageDrop(items, 1, 0)).toEqual({ id: '11', parentId: null, index: 0 });
  });

  test('at the end, becomes the next sibling of the row above', () => {
    // move 11 to the very end (after 2)
    expect(resolvePageDrop(items, 1, 3)).toEqual({ id: '11', parentId: null, index: 2 });
  });
});
