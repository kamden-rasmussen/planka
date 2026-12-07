/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const PROJECT_COLORS = [
  '#e8590c',
  '#3b5bdb',
  '#2f9e44',
  '#ae3ec9',
  '#0c8599',
  '#c2255c',
  '#e67700',
  '#5f3dc4',
];

/*
 * Groups root pages (already sorted) by board. Boards come with the project's boards
 * ({ id, name, position }); only boards with pages are returned, ordered like the boards.
 * Pages without a board, or filed under a board that is not known, are "general".
 */
export const groupRootPagesByBoard = (rootPages, boards) => {
  const boardById = {};

  boards.forEach((board) => {
    boardById[board.id] = board;
  });

  const pageIdsByBoardId = {};
  const generalPageIds = [];

  rootPages.forEach((page) => {
    if (page.boardId && boardById[page.boardId]) {
      if (!pageIdsByBoardId[page.boardId]) {
        pageIdsByBoardId[page.boardId] = [];
      }

      pageIdsByBoardId[page.boardId].push(page.id);
    } else {
      generalPageIds.push(page.id);
    }
  });

  return {
    boards: boards
      .filter((board) => pageIdsByBoardId[board.id])
      .map((board) => ({
        id: board.id,
        name: board.name,
        pageIds: pageIdsByBoardId[board.id],
      })),
    generalPageIds,
  };
};

// A stable color for a project, from its id
export const getProjectColor = (projectId) => {
  const key = String(projectId || '');
  let hash = 0;

  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) % 1000003;
  }

  return PROJECT_COLORS[hash % PROJECT_COLORS.length];
};

export const getProjectInitial = (name) => {
  const trimmed = (name || '').trim();

  return trimmed ? trimmed[0].toUpperCase() : '?';
};
