import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';

import PageCollabProvider from './page-collab-provider';
import socket from '../api/socket';

jest.mock('../api/socket', () => ({
  __esModule: true,
  default: {
    on: jest.fn(),
    off: jest.fn(),
    isConnected: () => true,
    post: jest.fn(),
  },
}));

const encode = (bytes) => Buffer.from(bytes).toString('base64');
const decode = (base64) => new Uint8Array(Buffer.from(base64, 'base64'));

// A fake server: one document, requests answered after `delay` ms, in order
const createServer = ({ delay = 20, failUpdates = false } = {}) => {
  const doc = new Y.Doc();
  const calls = [];
  let isJoined = false;

  socket.post.mockImplementation(
    (url, data) =>
      new Promise((resolve, reject) => {
        const action = url.split('/').pop();
        calls.push(action);

        setTimeout(() => {
          if (action === 'join') {
            isJoined = true;

            resolve({
              item: {
                state: encode(Y.encodeStateAsUpdate(doc, decode(data.stateVector))),
                stateVector: encode(Y.encodeStateVector(doc)),
                awareness: null,
                needsInit: false,
                canWrite: true,
              },
            });
          } else if (action === 'update') {
            if (failUpdates || !isJoined) {
              reject({ code: 'E_CONFLICT' }); // eslint-disable-line prefer-promise-reject-errors
            } else {
              Y.applyUpdate(doc, decode(data.update));
              resolve({});
            }
          } else {
            if (action === 'leave') {
              isJoined = false;
            }

            resolve({});
          }
        }, delay);
      }),
  );

  return { doc, calls };
};

const awarenesses = [];

const createProvider = (pageId) => {
  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  awarenesses.push(awareness);

  const provider = new PageCollabProvider({
    pageId,
    doc,
    awareness,
    getHeaders: () => ({}),
    onSynced: () => {},
    onWriteDenied: () => {},
    onReset: () => {},
  });

  return { doc, provider };
};

const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

afterEach(() => {
  awarenesses.splice(0).forEach((awareness) => awareness.destroy());
});

beforeAll(() => {
  global.window = {
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    atob: (value) => Buffer.from(value, 'base64').toString('binary'),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
});

test('destroy leaves only after the updates in flight are acknowledged', async () => {
  const server = createServer();
  const { doc, provider } = createProvider('page-a');

  await provider.start();

  doc.getText('t').insert(0, 'hello');
  await sleep(80); // batched and sent, not answered yet

  const isAcknowledged = await provider.destroy();

  expect(isAcknowledged).toBe(true);
  expect(server.calls.filter((call) => call !== 'awareness')).toEqual(['join', 'update', 'leave']);
  expect(server.doc.getText('t').toString()).toBe('hello');
});

test('an unacknowledged edit survives a remount', async () => {
  const failing = createServer({ failUpdates: true });
  const first = createProvider('page-b');

  await first.provider.start();

  first.doc.getText('t').insert(0, 'offline edit');
  await sleep(80);

  expect(await first.provider.destroy()).toBe(false);
  expect(failing.doc.getText('t').toString()).toBe('');

  // The next session (new document) starts from the unsent state and pushes it when joining
  const working = createServer();
  const second = createProvider('page-b');

  await second.provider.start();
  await sleep(120);

  expect(second.doc.getText('t').toString()).toBe('offline edit');
  expect(working.doc.getText('t').toString()).toBe('offline edit');

  expect(await second.provider.destroy()).toBe(true);
});

test('a provider is not settled while an update is unacknowledged', async () => {
  createServer({ delay: 40 });
  const { doc, provider } = createProvider('page-c');

  await provider.start();
  await sleep(100);

  expect(provider.isSettled()).toBe(true);

  doc.getText('t').insert(0, 'x');

  expect(provider.isSettled()).toBe(false); // batched, not sent yet
  await sleep(70);

  expect(provider.isSettled()).toBe(false);

  await sleep(60);

  expect(provider.isSettled()).toBe(true);

  await provider.destroy();
});
