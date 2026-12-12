/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Tabs of a page or a sheet: the item itself first (pinned), then its tabs ordered by position.

const POSITION_GAP = 65536;

// Position of a new tab, after the last one
export const getNextTabPosition = (tabs) => {
  const positions = tabs.filter((tab) => !tab.isOwner).map((tab) => tab.position);

  return (positions.length > 0 ? Math.max(...positions) : 0) + POSITION_GAP;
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
