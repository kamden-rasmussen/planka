/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import {
  getMovedTabIds,
  getNewTabName,
  getNextTabPosition,
  getTabMovePosition,
  sortTabs,
} from './tabs';

const tabs = [
  { id: 'owner', name: null, position: 0, isOwner: true },
  { id: 'a', name: 'Tab 2', position: 65536, isOwner: false },
  { id: 'b', name: 'B', position: 131072, isOwner: false },
  { id: 'c', name: 'C', position: 196608, isOwner: false },
];

describe('tabs', () => {
  test('next position goes after the last tab', () => {
    expect(getNextTabPosition(tabs)).toBe(262144);
    expect(getNextTabPosition([tabs[0]])).toBe(65536);
  });

  test('moves any tab, the owner included', () => {
    expect(getMovedTabIds(tabs, 0, 1)).toEqual(['a', 'owner', 'b', 'c']);
    expect(getMovedTabIds(tabs, 1, -1)).toEqual(['a', 'owner', 'b', 'c']);
    expect(getMovedTabIds(tabs, 0, -1)).toBeNull();
    expect(getMovedTabIds(tabs, 3, 1)).toBeNull();
  });

  test('sorts by position, the owner first among equals', () => {
    const moved = [{ ...tabs[0], position: 100000 }, tabs[1], tabs[2]];
    expect(sortTabs(moved).map((tab) => tab.id)).toEqual(['a', 'owner', 'b']);
    expect(sortTabs([{ ...tabs[1], position: 0 }, tabs[0]])[0].id).toBe('owner');
  });

  test('moves right between the next two tabs, or after the last', () => {
    expect(getTabMovePosition(tabs, 1, 1)).toBe((131072 + 196608) / 2);
    expect(getTabMovePosition(tabs, 2, 1)).toBe(196608 + 65536);
    expect(getTabMovePosition(tabs, 3, 1)).toBeNull();
  });

  test('moves left, but never before the first tab', () => {
    expect(getTabMovePosition(tabs, 3, -1)).toBe((65536 + 131072) / 2);
    expect(getTabMovePosition(tabs, 2, -1)).toBe(65536 / 2);
    expect(getTabMovePosition(tabs, 1, -1)).toBeNull();
    expect(getTabMovePosition(tabs, 0, 1)).toBeNull();
  });

  test('new tab names skip taken ones', () => {
    expect(getNewTabName(tabs.slice(0, 1), (n) => `Tab ${n}`)).toBe('Tab 2');
    expect(getNewTabName(tabs.slice(0, 2), (n) => `Tab ${n}`)).toBe('Tab 3');
    expect(getNewTabName([tabs[0], { name: 'Tab 3' }], (n) => `Tab ${n}`)).toBe('Tab 4');
  });
});
