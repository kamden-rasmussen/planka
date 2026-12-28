import { getEmbedPageId, isEmbedPath, saveReturnPath, takeReturnPath } from './paths';
import { parseReferencePath } from './reference';

const createStorage = () => {
  const items = new Map();

  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
};

test('reads the page of the embed route, under the base path', () => {
  expect(getEmbedPageId('/embed/pages/12')).toBe('12');
  expect(getEmbedPageId('/sub/embed/pages/12/', '/sub')).toBe('12');
  expect(getEmbedPageId('/pages/12')).toBeNull();
  expect(getEmbedPageId('/embed/pages/12', '/sub')).toBeNull();
  expect(getEmbedPageId('/embed/pages/abc')).toBeNull();
  expect(isEmbedPath('/sub/embed/pages/abc', '/sub')).toBe(true);
  expect(isEmbedPath('/pages/12')).toBe(false);
});

test('returns to the embedded page once after signing in', () => {
  const storage = createStorage();
  saveReturnPath(storage, '/embed/pages/12', 1000);

  expect(takeReturnPath(storage, '', 2000)).toBe('/embed/pages/12');
  expect(takeReturnPath(storage, '', 2000)).toBeNull();
});

test('does not return late, or anywhere else', () => {
  const storage = createStorage();

  saveReturnPath(storage, '/embed/pages/12', 0);
  expect(takeReturnPath(storage, '', 60 * 60 * 1000)).toBeNull();

  saveReturnPath(storage, '//example.com/embed/pages/12', 0);
  expect(takeReturnPath(storage, '', 1)).toBeNull();

  storage.setItem('embedReturn', 'nonsense');
  expect(takeReturnPath(storage, '', 1)).toBeNull();
});

test('parses card and board references', () => {
  expect(parseReferencePath('/cards/5')).toEqual({ kind: 'card', id: '5' });
  expect(parseReferencePath('/sub/boards/6', '/sub')).toEqual({ kind: 'board', id: '6' });
  expect(parseReferencePath('/pages/5')).toBeNull();
  expect(parseReferencePath('https://example.com/cards/5')).toBeNull();
  expect(parseReferencePath(null)).toBeNull();
});
