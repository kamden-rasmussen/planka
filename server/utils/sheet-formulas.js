/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Lookup formulas of sheets. A formula typed into a text cell is moved to the `formulas` map of the
// Yjs document (`<rowId>:<columnId>` to `{ formula, result }`) and the cell holds the result, so
// every client shows it as plain text. A cell whose value is no longer the result was typed over,
// and is left alone.

const { ColumnTypes, docToSnapshot } = require('./sheet-data');

const FORMULA_REGEXP = /^\s*=\s*(LOOKUP|TODAY|NEXTSUNDAY)\s*\(/i;
const TOKEN_REGEXP = /\s*(?:"((?:[^"]|"")*)"|'((?:[^']|'')*)'|([A-Za-z]+)|([(),]))/y;

const EMPTY_RESULT = '—';
const MAX_DEPTH = 5;

const Errors = {
  SYNTAX: '#ERROR',
  NO_TAB: '#NO TAB',
  NO_COLUMN: '#NO COLUMN',
  NOT_FOUND: '#NOT FOUND',
};

class FormulaError extends Error {}

const isFormula = (value) => typeof value === 'string' && FORMULA_REGEXP.test(value);

const normalize = (value) => String(value).trim().toLowerCase();

// Phones type curly quotes
const tokenize = (text) => {
  const source = text.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").trim().slice(1);
  const tokens = [];

  TOKEN_REGEXP.lastIndex = 0;

  while (TOKEN_REGEXP.lastIndex < source.length) {
    const match = TOKEN_REGEXP.exec(source);

    if (!match) {
      throw new FormulaError(Errors.SYNTAX);
    }

    const [, double, single, name, punctuation] = match;

    if (double !== undefined) {
      tokens.push({ string: double.replace(/""/g, '"') });
    } else if (single !== undefined) {
      tokens.push({ string: single.replace(/''/g, "'") });
    } else if (name !== undefined) {
      tokens.push({ name: name.toUpperCase() });
    } else {
      tokens.push({ punctuation });
    }
  }

  return tokens;
};

// Today (`YYYY-MM-DD`) in the time zone
const getToday = (timeZone, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

// Today when it is a Sunday
const getNextSunday = (today) => {
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + ((7 - date.getUTCDay()) % 7));

  return date.toISOString().slice(0, 10);
};

const formatValue = (column, value, userNameById) => {
  if (value === null || value === undefined || value === '') {
    return EMPTY_RESULT;
  }

  switch (column.type) {
    case ColumnTypes.SELECT: {
      const option = column.options.find((item) => item.id === value);
      return option ? option.name : EMPTY_RESULT;
    }
    case ColumnTypes.PERSON:
      return userNameById[value] || EMPTY_RESULT;
    case ColumnTypes.CHECKBOX:
      return value ? 'Yes' : 'No';
    default:
      return String(value);
  }
};

// LOOKUP(key, tab, column, [key column]): the value in `column` of the first row of the tab whose key
// column (the first date column, else the first column) is `key`
const lookup = ([key, tabName, columnName, keyColumnName], { tabs, userNameById }) => {
  const tab = tabs.find((item) => normalize(item.name) === normalize(tabName));

  if (!tab) {
    throw new FormulaError(Errors.NO_TAB);
  }

  const { columns, rows } = tab.data;
  const findColumn = (name) => columns.find((column) => normalize(column.name) === normalize(name));

  const column = findColumn(columnName);
  const keyColumn =
    keyColumnName === undefined
      ? columns.find((item) => item.type === ColumnTypes.DATE) || columns[0]
      : findColumn(keyColumnName);

  if (!column || !keyColumn) {
    throw new FormulaError(Errors.NO_COLUMN);
  }

  const row = rows.find(
    (item) =>
      normalize(formatValue(keyColumn, item.cells[keyColumn.id], userNameById)) === normalize(key),
  );

  if (!row) {
    throw new FormulaError(Errors.NOT_FOUND);
  }

  return formatValue(column, row.cells[column.id], userNameById);
};

const FUNCTIONS = {
  TODAY: { minArgs: 0, maxArgs: 0, call: (args, { today }) => today },
  NEXTSUNDAY: {
    minArgs: 0,
    maxArgs: 0,
    call: (args, { today }) => getNextSunday(today),
  },
  LOOKUP: { minArgs: 3, maxArgs: 4, call: lookup },
};

// The result of the formula. `context` is `{ tabs: [{ name, data }], today, userNameById }`.
const evaluate = (formula, context) => {
  try {
    const tokens = tokenize(formula);
    let position = 0;

    const take = (punctuation) => {
      if (tokens[position] && tokens[position].punctuation === punctuation) {
        position += 1;
        return true;
      }

      return false;
    };

    const parse = (depth) => {
      const token = tokens[position];
      position += 1;

      if (token && token.string !== undefined) {
        return token.string;
      }

      const fn = token && FUNCTIONS[token.name];

      if (!fn || depth > MAX_DEPTH || !take('(')) {
        throw new FormulaError(Errors.SYNTAX);
      }

      const args = [];

      if (!take(')')) {
        do {
          args.push(parse(depth + 1));
        } while (take(','));

        if (!take(')')) {
          throw new FormulaError(Errors.SYNTAX);
        }
      }

      if (args.length < fn.minArgs || args.length > fn.maxArgs) {
        throw new FormulaError(Errors.SYNTAX);
      }

      return fn.call(args, context);
    };

    const result = parse(0);

    if (position !== tokens.length) {
      throw new FormulaError(Errors.SYNTAX);
    }

    return result;
  } catch (error) {
    if (error instanceof FormulaError) {
      return error.message;
    }

    throw error;
  }
};

// Recalculates the formulas of the document. Returns whether it changed.
const applyFormulas = (doc, context) => {
  const formulas = doc.getMap('formulas');
  const cells = doc.getMap('cells');
  const columnDefs = doc.getMap('columnDefs');

  const textColumnIds = doc
    .getArray('columns')
    .toArray()
    .filter((id) => columnDefs.get(id) && columnDefs.get(id).get('type') === ColumnTypes.TEXT);

  let isChanged = false;

  doc.transact(() => {
    doc
      .getArray('rows')
      .toArray()
      .forEach((rowId) => {
        const rowCells = cells.get(rowId);

        if (!rowCells) {
          return;
        }

        textColumnIds.forEach((columnId) => {
          const value = rowCells.get(columnId);
          const key = `${rowId}:${columnId}`;
          const entry = formulas.get(key);

          let formula;
          if (isFormula(value)) {
            formula = value;
          } else if (entry && value !== undefined && entry.result === value) {
            ({ formula } = entry);
          } else {
            return;
          }

          const result = evaluate(formula, context);

          if (result !== value) {
            rowCells.set(columnId, result);
            formulas.set(key, { formula, result });
            isChanged = true;
          }
        });
      });
  });

  return isChanged;
};

const hasFormulas = (doc) =>
  doc.getMap('formulas').size > 0 ||
  docToSnapshot(doc).rows.some((row) => Object.values(row.cells).some(isFormula));

// Recalculates the tabs `[{ id, name, doc }]` of a sheet, which can read each other (and formula
// cells: a few passes settle chains). Returns the ids of the tabs that changed.
const recalculate = (tabs, { today, userNameById = {} }) => {
  const changedIds = new Set();
  const formulaTabs = tabs.filter((tab) => hasFormulas(tab.doc));

  for (let pass = 0; pass < MAX_DEPTH && formulaTabs.length > 0; pass += 1) {
    const context = {
      today,
      userNameById,
      tabs: tabs.map(({ name, doc }) => ({ name, data: docToSnapshot(doc) })),
    };

    let isChanged = false;

    formulaTabs.forEach((tab) => {
      if (applyFormulas(tab.doc, context)) {
        changedIds.add(tab.id);
        isChanged = true;
      }
    });

    if (!isChanged) {
      break;
    }
  }

  return [...changedIds];
};

// The formulas behind the current values (`<rowId>:<columnId>` to formula)
const getActiveFormulas = (doc) => {
  const result = {};

  doc.getMap('formulas').forEach(({ formula, result: value }, key) => {
    const [rowId, columnId] = key.split(':');
    const rowCells = doc.getMap('cells').get(rowId);

    if (rowCells && rowCells.get(columnId) === value) {
      result[key] = formula;
    }
  });

  return result;
};

module.exports = {
  getActiveFormulas,
  isFormula,
  evaluate,
  getToday,
  getNextSunday,
  applyFormulas,
  recalculate,
};
