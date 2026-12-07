/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Groups the root pages of a project under their boards for the page tree. Root pages without a
 * board (or with a board that is not known to the client) go to the "General" group (key null),
 * which is always listed last. Within a group the given order (the pages' positions) is kept.
 */
export const groupRootIdsByBoard = (rootIds, boardIdByPageId, boardNameById) => {
  const idsByKey = new Map();

  rootIds.forEach((id) => {
    const boardId = boardIdByPageId[id];
    const key = boardId && boardNameById[boardId] !== undefined ? boardId : null;

    if (!idsByKey.has(key)) {
      idsByKey.set(key, []);
    }

    idsByKey.get(key).push(id);
  });

  const groups = [...idsByKey.entries()]
    .filter(([key]) => key !== null)
    .map(([key, ids]) => ({
      key,
      name: boardNameById[key],
      rootIds: ids,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : 1));

  if (idsByKey.has(null)) {
    groups.push({
      key: null,
      name: null,
      rootIds: idsByKey.get(null),
    });
  }

  return groups;
};

/*
 * A root page can only be reordered inside its own group (its board is not changed by dragging).
 * Maps a drop at `displayIndex` among the displayed (grouped) root pages, the moved one excluded,
 * to the index among the root pages in position order (the moved one excluded too), which is what
 * the server expects. Returns null when the drop is not next to a page of the group of the moved
 * page.
 */
export const resolveRootDropIndex = ({
  displayRootIds,
  displayIndex,
  positionRootIds,
  groupKeyById,
  movedGroupKey,
}) => {
  const aboveId = displayRootIds[displayIndex - 1];
  const belowId = displayRootIds[displayIndex];

  if (aboveId !== undefined && groupKeyById[aboveId] === movedGroupKey) {
    return positionRootIds.indexOf(aboveId) + 1;
  }

  if (belowId !== undefined && groupKeyById[belowId] === movedGroupKey) {
    return positionRootIds.indexOf(belowId);
  }

  return null;
};
