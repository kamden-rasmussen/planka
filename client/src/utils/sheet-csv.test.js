import { buildCsv, parseCsv, parseTsv, snapshotToTable, tableToSnapshot } from './sheet-csv';

const snapshot = () => ({
  columns: [
    { id: 'c1', name: 'Name', type: 'text', width: 200, options: [] },
    { id: 'c2', name: 'Qty', type: 'number', width: 100, options: [] },
    {
      id: 'c3',
      name: 'Status',
      type: 'select',
      width: 120,
      options: [
        { id: 'o1', name: 'Open', color: '#111' },
        { id: 'o2', name: 'Done', color: '#222' },
      ],
    },
  ],
  rows: [
    { id: 'r1', cells: { c1: 'Banana', c2: 3, c3: 'o1' } },
    { id: 'r2', cells: { c1: 'apple', c2: 10 } },
    { id: 'r3', cells: { c1: 'Cherry', c3: 'o2' } },
  ],
});

describe('csv', () => {
  test('parses quotes, commas, newlines and CRLF', () => {
    expect(parseCsv('a,b\r\n"x, y","He said ""hi"""\n"multi\nline",\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'He said "hi"'],
      ['multi\nline', ''],
    ]);
  });

  test('parses TSV and handles a BOM and no trailing newline', () => {
    expect(parseTsv('1\t2\n3\t4')).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
    expect(parseCsv('﻿a,b')).toEqual([['a', 'b']]);
    expect(parseCsv('')).toEqual([]);
  });

  test('builds csv with quoting', () => {
    expect(
      buildCsv([
        ['a', 'b,c'],
        ['say "x"', 'line\nbreak'],
      ]),
    ).toBe('a,"b,c"\n"say ""x""","line\nbreak"\n');
  });

  test('exports select names and rows from a snapshot', () => {
    expect(buildCsv(snapshotToTable(snapshot()))).toBe(
      'Name,Qty,Status\nBanana,3,Open\napple,10,\nCherry,,Done\n',
    );
  });

  test('imports a table, guessing the column types', () => {
    const result = tableToSnapshot(
      parseCsv('Name,Qty,Due,Done,Note\nA,1,2026-01-02,true,\nB,2.5,2026-02-03,false,x\n'),
    );

    expect(result.columns.map((column) => column.type)).toEqual([
      'text',
      'number',
      'date',
      'checkbox',
      'text',
    ]);
    expect(result.rows).toHaveLength(2);

    const [name, qty, due, done] = result.columns.map((column) => column.id);

    expect(result.rows[1].cells).toMatchObject({
      [name]: 'B',
      [qty]: 2.5,
      [due]: '2026-02-03',
      [done]: false,
    });
    expect(Object.keys(result.rows[0].cells)).toHaveLength(4);
  });

  test('names blank headers and pads short rows', () => {
    const result = tableToSnapshot([['', 'B'], ['1']]);

    expect(result.columns.map((column) => column.name)).toEqual(['Column 1', 'B']);
    expect(result.rows[0].cells[result.columns[0].id]).toBe(1);
  });
});
