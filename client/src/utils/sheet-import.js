/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// A CSV imported into a new sheet is parsed on the client: once the (empty) sheet exists, the
// first writer to open it builds its initial document from the parsed table, which is kept here
// until then.

const pendingImports = new Map();

export const setPendingImport = (sheetId, table) => {
  pendingImports.set(sheetId, table);
};

export const takePendingImport = (sheetId) => {
  const table = pendingImports.get(sheetId);
  pendingImports.delete(sheetId);

  return table || null;
};
