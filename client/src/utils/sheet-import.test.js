import { MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from './sheet-csv';
import { buildColumnOperations, buildRowBatches, MAX_BATCH_OPERATIONS } from './sheet-import';

describe('sheet import operations', () => {
  test('builds a text column per header, naming blank headers', () => {
    expect(
      buildColumnOperations([
        [' Name ', '', 'Qty'],
        ['a', 'b'],
      ]),
    ).toEqual([
      { op: 'addColumn', name: 'Name', type: 'text' },
      { op: 'addColumn', name: 'Column 2', type: 'text' },
      { op: 'addColumn', name: 'Qty', type: 'text' },
    ]);
  });

  test('uses the widest row for the column count and caps it', () => {
    expect(buildColumnOperations([['a'], ['1', '2', '3']])).toHaveLength(3);

    const wide = buildColumnOperations([Array.from({ length: 150 }, () => 'x')]);
    expect(wide).toHaveLength(MAX_IMPORT_COLUMNS);
  });

  test('returns no columns for an empty table', () => {
    expect(buildColumnOperations([])).toEqual([]);
  });

  test('keys row cells by column id and leaves out empty cells', () => {
    const table = [['Name', 'Name', 'Qty'], ['Alice', 'Smith', ''], ['Bob']];

    expect(buildRowBatches(table, ['c1', 'c2', 'c3'])).toEqual([
      [
        { op: 'addRow', cells: { c1: 'Alice', c2: 'Smith' } },
        { op: 'addRow', cells: { c1: 'Bob' } },
      ],
    ]);
  });

  test('skips the header row and caps the rows', () => {
    const table = [['h'], ...Array.from({ length: MAX_IMPORT_ROWS + 10 }, (_, i) => [`${i}`])];
    const operations = buildRowBatches(table, ['c1']).flat();

    expect(operations).toHaveLength(MAX_IMPORT_ROWS);
    expect(operations[0].cells).toEqual({ c1: '0' });
  });

  test('splits rows into batches of at most 500 operations', () => {
    const table = [['h'], ...Array.from({ length: 1201 }, () => ['x'])];

    expect(buildRowBatches(table, ['c1']).map((batch) => batch.length)).toEqual([
      MAX_BATCH_OPERATIONS,
      MAX_BATCH_OPERATIONS,
      201,
    ]);
  });

  test('returns no batches without rows', () => {
    expect(buildRowBatches([['h']], ['c1'])).toEqual([]);
  });
});
