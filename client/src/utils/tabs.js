/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Tabs of a page or a sheet: the item itself and its tabs, by position. A page's own tab is pinned
// first; a sheet's can be anywhere.

const POSITION_GAP = 65536;

// Position of a new tab, after the last one
export const getNextTabPosition = (tabs) =>
  Math.max(0, ...tabs.map((tab) => tab.position)) + POSITION_GAP;

// The owner goes first among equals, so one that was never moved (position 0) leads
export const sortTabs = (tabs) =>
  [...tabs].sort(
    (a, b) =>
      a.position - b.position || Number(b.isOwner) - Number(a.isOwner) || a.id.localeCompare(b.id),
  );

// The ids of the tabs with the one at `index` moved one step left (-1) or right (1), null when it
// can't move
export const getMovedTabIds = (tabs, index, direction) => {
  const targetIndex = index + direction;

  if (targetIndex < 0 || targetIndex >= tabs.length) {
    return null;
  }

  const ids = tabs.map((tab) => tab.id);
  [ids[index], ids[targetIndex]] = [ids[targetIndex], ids[index]];

  return ids;
};

// Position that moves the tab at `index` one step left (-1) or right (1), null when it can't move.
// The first tab (the item itself) never moves and nothing goes before it.
export const getTabMovePosition = (tabs, index, direction) => {
  const targetIndex = index + direction;

  if (index < 1 || targetIndex < 1 || targetIndex >= tabs.length) {
    return null;
  }

  // The tab goes between the target tab and the tab beyond it
  const target = tabs[targetIndex];
  const beyond = tabs[targetIndex + direction];

  if (direction > 0) {
    return beyond ? (target.position + beyond.position) / 2 : target.position + POSITION_GAP;
  }

  const lowerPosition = beyond && !beyond.isOwner ? beyond.position : 0;

  return (lowerPosition + target.position) / 2;
};

// "Tab 2", "Tab 3"... the first free number from the count of tabs + 1
export const getNewTabName = (tabs, makeName) => {
  const names = new Set(tabs.map((tab) => tab.name));

  let number = tabs.length + 1;

  while (names.has(makeName(number))) {
    number += 1;
  }

  return makeName(number);
};
