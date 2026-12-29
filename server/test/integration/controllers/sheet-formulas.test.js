const { expect } = require('chai');

const { createUser, createProject, createBoard, makeApi } = require('../../fixtures');

describe('Sheet formulas (controllers)', () => {
  let api;
  let project;

  const post = async (url, body) => {
    const response = await api.post(url, body);

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body;
  };

  before(async () => {
    const { user, accessToken } = await createUser({ name: 'sf-manager' });

    api = makeApi(accessToken);
    project = await createProject(user, { name: 'Sheet formulas project' });
    await createBoard(project, user);
  });

  it('answers with results from another tab, and keeps the formula for later edits', async () => {
    const createSheet = async (body) => (await post(`/projects/${project.id}/sheets`, body)).item;

    const source = await createSheet({ position: 65536, name: 'Speakers' });
    const summary = await createSheet({
      position: 131072,
      name: 'Summary',
      isTab: true,
      parentId: source.id,
    });

    const apply = (sheet, operations) => post(`/sheets/${sheet.id}/operations`, { operations });

    const built = await apply(source, [
      { op: 'addColumn', name: 'Date', type: 'date' },
      { op: 'addColumn', name: 'Speaker', type: 'text' },
      { op: 'addRow', cells: { Date: '2027-01-03', Speaker: 'Alice' } },
    ]);

    const [, speakerColumnId] = built.included.results.map((result) => result.columnId);
    const sourceRowId = built.included.results[2].rowId;

    const answered = await apply(summary, [
      { op: 'addColumn', name: 'Who', type: 'text' },
      {
        op: 'addRow',
        cells: { Who: '=LOOKUP("2027-01-03", "Sheet 1", "Speaker")' },
      },
    ]);

    const [{ columnId }, { rowId }] = answered.included.results;
    const valueOf = (data) => data.rows.find((row) => row.id === rowId).cells[columnId];

    expect(valueOf(answered.included.data)).to.equal('Alice');

    await apply(source, [
      {
        op: 'setCell',
        rowId: sourceRowId,
        columnId: speakerColumnId,
        value: 'Bob',
      },
    ]);

    const shown = await api.get(`/sheets/${summary.id}`);
    expect(Object.values(shown.body.included.formulas)).to.deep.equal([
      '=LOOKUP("2027-01-03", "Sheet 1", "Speaker")',
    ]);
    expect(valueOf(shown.body.included.data)).to.equal('Bob');
  });
});
