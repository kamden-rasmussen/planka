/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Operations that write a parsed CSV table (first row: the header) into a new sheet. The columns
// come first: the ids they get are returned by the server, and the rows key their cells by those
// ids, so duplicate headers keep their own columns.

import { MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from './sheet-csv';

export const MAX_BATCH_OPERATIONS = 500;

const MAX_NAME_LENGTH = 1024;

const chunk = (items, size) => {
  const batches = [];

  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }

  return batches;
};

// One text column per header cell, blank headers are named "Column N"
export const buildColumnOperations = (table) => {
  const width = Math.min(MAX_IMPORT_COLUMNS, Math.max(0, ...table.map((row) => row.length)));
  const header = table[0] || [];

  return Array.from({ length: width }, (_, index) => ({
    op: 'addColumn',
    name: ((header[index] || '').trim() || `Column ${index + 1}`).slice(0, MAX_NAME_LENGTH),
    type: 'text',
  }));
};

// `columnIds[i]` is the id of the column of the i-th header cell. Empty cells are left out.
export const buildRowBatches = (table, columnIds) => {
  const operations = table.slice(1, MAX_IMPORT_ROWS + 1).map((line) => {
    const cells = {};

    columnIds.forEach((columnId, index) => {
      const value = line[index];

      if (value !== undefined && value !== '') {
        cells[columnId] = value;
      }
    });

    return {
      op: 'addRow',
      cells,
    };
  });

  return chunk(operations, MAX_BATCH_OPERATIONS);
};
