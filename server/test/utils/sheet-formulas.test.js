const { expect } = require('chai');
const Y = require('yjs');

const { buildState, docToSnapshot } = require('../../utils/sheet-data');
const { evaluate, getNextSunday, getToday, recalculate } = require('../../utils/sheet-formulas');

const column = (id, name, type = 'text') => ({ id, name, type, options: [] });

const makeDoc = (columns, rows) => {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, buildState({ columns, rows }));
  return doc;
};

const speakers = () =>
  makeDoc(
    [column('d', 'Date', 'date'), column('s', 'Speaker 1'), column('t', 'Topic')],
    [
      { id: 'r1', cells: { d: '2027-01-03', s: 'Alice' } },
      { id: 'r2', cells: { d: '2027-01-10', s: 'Bob' } },
    ],
  );

const summary = (formula) => makeDoc([column('a', 'Who')], [{ id: 'x', cells: { a: formula } }]);

const tabsOf = (formula) => {
  const tabs = [
    { id: '1', name: 'Prayer & Speakers', doc: speakers() },
    { id: '2', name: 'This Sunday', doc: summary(formula) },
  ];

  return { tabs, read: () => docToSnapshot(tabs[1].doc).rows[0].cells.a };
};

const context = { today: '2026-12-28' };

describe('utils/sheet-formulas', () => {
  it('finds dates in the time zone and the coming Sunday', () => {
    const now = new Date('2027-01-04T03:00:00Z'); // Sunday evening in Denver

    expect(getToday('America/Denver', now)).to.equal('2027-01-03');
    expect(getNextSunday('2027-01-03')).to.equal('2027-01-03');
    expect(getNextSunday('2026-12-28')).to.equal('2027-01-03');
  });

  it('looks up another tab, with curly quotes and any case', () => {
    const { tabs, read } = tabsOf('=lookup(nextsunday(), “prayer & speakers”, “speaker 1”)');

    expect(recalculate(tabs, context)).to.deep.equal(['2']);
    expect(read()).to.equal('Alice');
    expect(recalculate(tabs, context)).to.deep.equal([]);
  });

  it('follows the source and the day', () => {
    const { tabs, read } = tabsOf('=LOOKUP(NEXTSUNDAY(), "Prayer & Speakers", "Speaker 1")');

    recalculate(tabs, context);
    tabs[0].doc.getMap('cells').get('r1').set('s', 'Carol');
    recalculate(tabs, context);
    expect(read()).to.equal('Carol');

    recalculate(tabs, { today: '2027-01-04' });
    expect(read()).to.equal('Bob');
  });

  it('leaves a result that was typed over alone', () => {
    const { tabs, read } = tabsOf('=NEXTSUNDAY()');

    recalculate(tabs, context);
    tabs[1].doc.getMap('cells').get('x').set('a', 'by hand');
    recalculate(tabs, { today: '2027-01-04' });

    expect(read()).to.equal('by hand');
  });

  it('reports what is wrong', () => {
    const tabs = [{ name: 'A', data: docToSnapshot(speakers()) }];
    const run = (formula) => evaluate(formula, { tabs, today: '2026-12-28', userNameById: {} });

    expect(run('=LOOKUP("2027-01-03", "B", "Topic")')).to.equal('#NO TAB');
    expect(run('=LOOKUP("2027-01-03", "A", "Nope")')).to.equal('#NO COLUMN');
    expect(run('=LOOKUP("2027-02-07", "A", "Topic")')).to.equal('#NOT FOUND');
    expect(run('=LOOKUP("2027-01-03", "A", "Topic")')).to.equal('—');
    expect(run('=LOOKUP("Bob", "A", "Date", "Speaker 1")')).to.equal('2027-01-10');
    expect(run('=LOOKUP("2027-01-03")')).to.equal('#ERROR');
    expect(run('=TODAY() + 1')).to.equal('#ERROR');
  });
});
