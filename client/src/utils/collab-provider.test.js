import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';

import CollabProvider from './collab-provider';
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

const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const awarenesses = [];

const createProvider = (type, id, options = {}) => {
  const doc = new Y.Doc();
  const awareness = new Awareness(doc);
  awarenesses.push(awareness);

  const callbacks = {
    onSynced: jest.fn(),
    onWriteDenied: jest.fn(),
    onReset: jest.fn(),
  };

  const provider = new CollabProvider({
    type,
    id,
    doc,
    awareness,
    getHeaders: () => ({}),
    ...callbacks,
    ...options,
  });

  return { doc, provider, ...callbacks };
};

// Answers requests like a server whose document is empty
const mockServer = () => {
  const urls = [];

  socket.post.mockImplementation((url) => {
    if (!url.endsWith('/awareness')) {
      urls.push(url);
    }

    if (url.endsWith('/join')) {
      return Promise.resolve({
        item: {
          state: encode(Y.encodeStateAsUpdate(new Y.Doc())),
          stateVector: encode(Y.encodeStateVector(new Y.Doc())),
          awareness: null,
          needsInit: false,
          canWrite: true,
        },
      });
    }

    return Promise.resolve({});
  });

  return urls;
};

const getHandler = (event) => {
  const call = socket.on.mock.calls.filter(([name]) => name === event).pop();

  return call && call[1];
};

beforeAll(() => {
  global.window = {
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    atob: (value) => Buffer.from(value, 'base64').toString('binary'),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
});

afterEach(() => {
  awarenesses.splice(0).forEach((awareness) => awareness.destroy());
  jest.clearAllMocks();
});

describe.each(['page', 'sheet'])('CollabProvider (%s)', (type) => {
  const idKey = `${type}Id`;

  test('uses the type-keyed endpoint and events', async () => {
    const urls = mockServer();
    const { provider, onSynced } = createProvider(type, 'a1');

    await provider.start();

    expect(urls).toEqual([`/${type}s/a1/collab/join`]);
    expect(onSynced).toHaveBeenCalledWith({ needsInit: false, canWrite: true });
    await sleep(120);
    expect(provider.isSettled()).toBe(true);

    const events = [`${type}DocUpdate`, `${type}Awareness`, `${type}DocReset`];

    events.forEach((event) => {
      expect(socket.on).toHaveBeenCalledWith(event, expect.any(Function));
    });

    await provider.destroy();

    events.forEach((event) => {
      expect(socket.off).toHaveBeenCalledWith(event, expect.any(Function));
    });
    expect(urls[urls.length - 1]).toBe(`/${type}s/a1/collab/leave`);
  });

  test('pushes local edits to the endpoint', async () => {
    const urls = mockServer();
    const { doc, provider } = createProvider(type, 'a2');

    await provider.start();
    doc.getMap('m').set('k', 'v');
    await sleep(120);

    expect(urls).toContain(`/${type}s/a2/collab/update`);

    await provider.destroy();
  });

  test('applies remote updates of its own id only', async () => {
    mockServer();
    const { doc, provider } = createProvider(type, 'a3');

    await provider.start();

    const remote = new Y.Doc();
    remote.getMap('m').set('k', 'v');
    const update = encode(Y.encodeStateAsUpdate(remote));
    const handle = getHandler(`${type}DocUpdate`);

    handle({ [idKey]: 'other', update });
    expect(doc.getMap('m').get('k')).toBeUndefined();

    handle({ [idKey]: 'a3', update });
    expect(doc.getMap('m').get('k')).toBe('v');

    await provider.destroy();
  });

  test('reports a reset of its own id only', async () => {
    mockServer();
    const { provider, onReset } = createProvider(type, 'a4');

    await provider.start();

    const handle = getHandler(`${type}DocReset`);

    handle({ [idKey]: 'other' });
    expect(onReset).not.toHaveBeenCalled();

    handle({ [idKey]: 'a4' });
    expect(onReset).toHaveBeenCalledTimes(1);

    await provider.destroy();
  });

  test('stashes unsent edits per (type, id) across remounts', async () => {
    mockServer();
    socket.post.mockImplementation((url) =>
      url.endsWith('/join') ? new Promise(() => {}) : Promise.resolve({}),
    );

    // Never joined: the document is kept for the next provider of the same object
    const first = createProvider(type, 'a5');
    first.provider.start();
    first.doc.getMap('m').set('k', 'unsent');
    first.provider.destroy();

    mockServer();

    const second = createProvider(type, 'a5');
    await second.provider.start();
    expect(second.doc.getMap('m').get('k')).toBe('unsent');
    await second.provider.destroy();

    // Another object, or the same id of another type, does not get it
    const third = createProvider(type === 'page' ? 'sheet' : 'page', 'a5');
    await third.provider.start();
    expect(third.doc.getMap('m').get('k')).toBeUndefined();
    await third.provider.destroy();
  });

  test('honors endpoint, events and idKey overrides', async () => {
    const urls = mockServer();
    const { provider } = createProvider(type, 'a6', {
      endpoint: '/custom/a6/collab',
      events: { update: 'customUpdate' },
      idKey: 'customId',
    });

    await provider.start();

    expect(urls).toEqual(['/custom/a6/collab/join']);
    expect(socket.on).toHaveBeenCalledWith('customUpdate', expect.any(Function));

    await provider.destroy();
  });
});

describe('CollabProvider unsent changes', () => {
  test('a provider that only received has none, also while disconnected', async () => {
    mockServer();
    const { provider } = createProvider('page', 'u1');

    await provider.start();
    await sleep(120);
    getHandler('disconnect')();

    expect(provider.hasUnsentChanges()).toBe(false);

    await provider.destroy();
  });

  test('a local edit is unsent until the server acknowledged it', async () => {
    mockServer();
    const { doc, provider } = createProvider('page', 'u2');

    await provider.start();
    doc.getMap('m').set('k', 'v');

    expect(provider.hasUnsentChanges()).toBe(true);

    await sleep(120);
    getHandler('disconnect')();

    expect(provider.hasUnsentChanges()).toBe(false);

    await provider.destroy();
  });

  test('an edit made while disconnected stays unsent', async () => {
    mockServer();
    const { doc, provider } = createProvider('page', 'u3');

    await provider.start();
    await sleep(120);
    getHandler('disconnect')();
    doc.getMap('m').set('k', 'v');

    expect(provider.hasUnsentChanges()).toBe(true);

    await provider.destroy();
  });

  test('stays unsent when write access is gone on the rejoin', async () => {
    mockServer();
    const { doc, provider } = createProvider('page', 'u4');

    await provider.start();
    await sleep(120);
    getHandler('disconnect')();
    doc.getMap('m').set('k', 'v');

    socket.post.mockImplementation(() =>
      Promise.resolve({
        item: {
          state: encode(Y.encodeStateAsUpdate(new Y.Doc())),
          stateVector: encode(Y.encodeStateVector(new Y.Doc())),
          awareness: null,
          needsInit: false,
          canWrite: false,
        },
      }),
    );
    await provider.join();

    expect(provider.hasUnsentChanges()).toBe(true);

    await provider.destroy();
  });

  test('a provider closed before it ever joined leaves nothing unsent behind', async () => {
    socket.post.mockImplementation(() => new Promise(() => {})); // offline: no answer
    const first = createProvider('page', 'u5');
    first.provider.start();
    await sleep(10);
    first.doc.getMap('m').set('k', 'v'); // what an editor writes on its own
    expect(first.provider.hasUnsentChanges()).toBe(false);
    await first.provider.destroy();

    const second = createProvider('page', 'u5');
    second.provider.start();
    await sleep(10);

    expect(second.provider.hasUnsentChanges()).toBe(false);

    mockServer();
    await second.provider.destroy();
  });
});
