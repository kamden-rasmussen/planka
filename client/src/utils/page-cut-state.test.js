import { readCutState, writeCutState } from './page-cut-state';

const createStorage = () => {
  const data = {};

  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
};

const throwingStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

describe('page cut state', () => {
  test('round-trips per page', () => {
    const storage = createStorage();

    writeCutState('1', { 0: true, 2: false }, storage);
    writeCutState('2', { 1: true }, storage);

    expect(readCutState('1', storage)).toEqual({ 0: true, 2: false });
    expect(readCutState('2', storage)).toEqual({ 1: true });
    expect(readCutState('3', storage)).toEqual({});
  });

  test('removes the key when empty', () => {
    const storage = createStorage();

    writeCutState('1', { 0: true }, storage);
    writeCutState('1', {}, storage);

    expect(Object.keys(storage.data)).toEqual([]);
  });

  test('ignores corrupt values', () => {
    const storage = createStorage();
    storage.setItem('planka.pages.cuts.1', '{not json');

    expect(readCutState('1', storage)).toEqual({});
  });

  test('survives unavailable storage', () => {
    expect(readCutState('1', throwingStorage)).toEqual({});
    expect(() => writeCutState('1', { 0: true }, throwingStorage)).not.toThrow();
  });
});
