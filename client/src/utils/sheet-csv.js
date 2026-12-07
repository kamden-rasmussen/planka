/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { coerceValue, createId, DEFAULT_COLUMN_WIDTH, displayValue } from './sheet-doc';

// Parses delimiter separated text (RFC 4180 quoting) into rows of strings. A trailing newline
// does not add an empty row.
export const parseDelimited = (text, delimiter = ',') => {
  const rows = [];

  let row = [];
  let field = '';
  let isQuoted = false;
  let isFieldStarted = false;

  const endField = () => {
    row.push(field);
    field = '';
    isFieldStarted = false;
  };

  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // BOM

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (isQuoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          isQuoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"' && !isFieldStarted) {
      isQuoted = true;
      isFieldStarted = true;
    } else if (char === delimiter) {
      endField();
    } else if (char === '\r') {
      if (source[i + 1] === '\n') {
        i += 1;
      }

      endRow();
    } else if (char === '\n') {
      endRow();
    } else {
      field += char;
      isFieldStarted = true;
    }
  }

  if (field !== '' || isFieldStarted || row.length > 0) {
    endRow();
  }

  return rows;
};

export const parseCsv = (text) => parseDelimited(text, ',');

// Text copied from a spreadsheet: tab separated
export const parseTsv = (text) => parseDelimited(text, '\t');

const quote = (value, delimiter) => {
  if (
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.includes(delimiter)
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return value;
};

export const buildDelimited = (table, delimiter = ',') =>
  table
    .map((row) => row.map((value) => quote(String(value), delimiter)).join(delimiter))
    .join('\n');

export const buildCsv = (table) => `${buildDelimited(table, ',')}\n`;

// Header row of column names, then the displayed text of every cell
export const snapshotToTable = (snapshot, ctx = {}) => [
  snapshot.columns.map((column) => column.name),
  ...snapshot.rows.map((row) =>
    snapshot.columns.map((column) => displayValue(column, row.cells[column.id], ctx)),
  ),
];

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_COLUMNS = 100;

const inferType = (values) => {
  const filled = values.filter((value) => value !== '');

  if (filled.length === 0) {
    return 'text';
  }

  const matches = (type) =>
    filled.every((value) => {
      if (type === 'number' && !/^[-+]?[\d,]*\.?\d+(e[-+]?\d+)?$/i.test(value.trim())) {
        return false;
      }

      if (type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        return false;
      }

      return coerceValue({ type }, value) !== null;
    });

  if (filled.every((value) => ['true', 'false'].includes(value.trim().toLowerCase()))) {
    return 'checkbox';
  }

  if (matches('number')) {
    return 'number';
  }

  return matches('date') ? 'date' : 'text';
};

// A snapshot of a parsed table: the first row is the header, the types are guessed from the values
export const tableToSnapshot = (table) => {
  const width = Math.min(MAX_IMPORT_COLUMNS, Math.max(0, ...table.map((row) => row.length)));
  const header = table[0] || [];
  const body = table.slice(1, MAX_IMPORT_ROWS + 1);

  const columns = Array.from({ length: width }, (_, index) => {
    const values = body.map((row) => (row[index] === undefined ? '' : row[index]));

    return {
      id: createId(),
      name: (header[index] || '').trim() || `Column ${index + 1}`,
      type: inferType(values),
      width: DEFAULT_COLUMN_WIDTH,
      options: [],
    };
  });

  const rows = body.map((line) => {
    const cells = {};

    columns.forEach((column, index) => {
      const value = coerceValue(column, line[index]);

      if (value !== null) {
        cells[column.id] = value;
      }
    });

    return {
      id: createId(),
      cells,
    };
  });

  return { columns, rows };
};
