/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Keeps the formula results of sheets up to date: after edits (`schedule` / `run`), and
// periodically, for the change of day and renamed tabs (`start`).

const Y = require('yjs');

const sheetCollab = require('./sheet-collab');
const { buildState, docToSnapshot } = require('./sheet-data');
const { getActiveFormulas, getToday, recalculate } = require('./sheet-formulas');

const DEBOUNCE_DELAY = 500;
const PERIOD = 5 * 60 * 1000;
const DEFAULT_TIME_ZONE = 'America/Denver';
const FIRST_TAB_NAME = 'Sheet 1';

const timeouts = new Map(); // sheet id -> timeout
const chains = new Map(); // sheet id -> Promise of the last run

const isDocBlank = (doc) =>
  doc.getArray('columns').length === 0 && doc.getArray('rows').length === 0;

// The document of a tab, built from the snapshot when it was never co-edited
const fillDoc = (doc, data) => {
  if (isDocBlank(doc) && data) {
    Y.applyUpdate(doc, buildState(data));
  }
};

const loadDoc = async (id) => {
  const doc = new Y.Doc({ gc: false });
  const state = await sheetCollab.getState(id);

  if (state) {
    Y.applyUpdate(doc, new Uint8Array(state));
  }

  fillDoc(doc, await Sheet.qm.getDataById(id));

  return doc;
};

const getUserNameById = async (tabs) => {
  const ids = new Set();

  tabs.forEach(({ doc }) => {
    const { columns, rows } = docToSnapshot(doc);

    columns
      .filter((column) => column.type === 'person')
      .forEach((column) => {
        rows.forEach((row) => {
          if (row.cells[column.id]) {
            ids.add(row.cells[column.id]);
          }
        });
      });
  });

  const users = await User.qm.getByIds([...ids]);

  return _.mapValues(_.keyBy(users, 'id'), (user) => user.name || user.username);
};

const recalculateSheet = async (sheetId) => {
  const sheet = await Sheet.qm.getOneById(sheetId);

  if (!sheet) {
    return;
  }

  const records = [sheet, ...(await Sheet.qm.getByParentIds([sheet.id]))];

  const tabs = await Promise.all(
    records.map(async (record) => ({
      record,
      id: record.id,
      name: record.id === sheet.id ? record.tabName || FIRST_TAB_NAME : record.name,
      doc: await loadDoc(record.id),
    })),
  );

  const context = {
    today: getToday(process.env.FORMULA_TIME_ZONE || DEFAULT_TIME_ZONE),
    userNameById: await getUserNameById(tabs),
  };

  const changedIds = recalculate(tabs, context);

  if (changedIds.length === 0) {
    return;
  }

  const { readerUserIdsBySheetId } = await sails.helpers.sheets.getAccessSnapshot(sheet.projectId);

  // eslint-disable-next-line no-restricted-syntax
  for (const tab of tabs.filter(({ id }) => changedIds.includes(id))) {
    // eslint-disable-next-line no-await-in-loop
    const data = await Sheet.qm.getDataById(tab.id);

    // Recalculated on the live document, which may have moved on since it was read
    // eslint-disable-next-line no-await-in-loop
    const { read: snapshot } = await sheetCollab.mutate(
      tab.id,
      (doc) => {
        fillDoc(doc, data);

        recalculate(
          tabs.map((item) => (item.id === tab.id ? { ...item, doc } : item)),
          context,
        );
      },
      docToSnapshot,
    );

    // eslint-disable-next-line no-await-in-loop
    await Sheet.qm.setDataById(tab.id, snapshot);

    // eslint-disable-next-line no-await-in-loop
    await sails.helpers.sheets.broadcastToReaders.with({
      readerUserIdsBySheetId,
      messages: [
        {
          sheetId: tab.id,
          event: 'sheetUpdate',
          data: {
            item: { ...tab.record, data: snapshot },
          },
        },
      ],
    });
  }
};

const getFormulas = async (id) => getActiveFormulas(await loadDoc(id));

// The sheet that holds the tabs
const getRootId = (sheet) => (sheet.isTab ? sheet.parentId : sheet.id);

// Recalculates the sheet and its tabs, after the runs already under way. Failures are only logged:
// the edit that led here has been saved.
const run = (sheetId) => {
  const promise = Promise.resolve(chains.get(sheetId))
    .then(() => recalculateSheet(sheetId))
    .catch((error) => {
      sails.log.error(`Could not recalculate the sheet ${sheetId}: ${error.stack || error}`);
    });

  chains.set(sheetId, promise);

  promise.then(() => {
    if (chains.get(sheetId) === promise) {
      chains.delete(sheetId);
    }
  });

  return promise;
};

// Recalculates soon, once for a burst of edits
const schedule = async (id) => {
  const sheet = await Sheet.qm.getOneById(id);

  if (!sheet) {
    return;
  }

  const sheetId = getRootId(sheet);

  if (!timeouts.has(sheetId)) {
    timeouts.set(
      sheetId,
      setTimeout(() => {
        timeouts.delete(sheetId);
        run(sheetId);
      }, DEBOUNCE_DELAY),
    );
  }
};

const runAll = async () => {
  const sheets = await Sheet.qm.getAll();

  // eslint-disable-next-line no-restricted-syntax
  for (const sheet of sheets.filter((item) => !item.isTab)) {
    // eslint-disable-next-line no-await-in-loop
    await run(sheet.id);
  }
};

const start = () => {
  const tick = () => runAll().catch((error) => sails.log.error(error));

  setTimeout(tick, 10000).unref();
  setInterval(tick, PERIOD).unref();
};

module.exports = {
  getFormulas,
  getRootId,
  run,
  schedule,
  start,
};
