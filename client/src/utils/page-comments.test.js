import { buildThreads, isOpenThread, removeComments, upsertComment } from './page-comments';

const comment = (id, values = {}) => ({ id, parentId: null, status: 'open', ...values });

describe('upsertComment', () => {
  test('adds in the order of creation, whatever the order of arrival', () => {
    let comments = [];

    comments = upsertComment(comments, comment('10'));
    comments = upsertComment(comments, comment('9'));
    comments = upsertComment(comments, comment('100'));

    expect(comments.map(({ id }) => id)).toEqual(['9', '10', '100']);
  });

  test('merges an update into the existing comment', () => {
    const comments = upsertComment([comment('1', { body: 'a' })], { id: '1', status: 'resolved' });

    expect(comments).toEqual([comment('1', { body: 'a', status: 'resolved' })]);
  });
});

describe('removeComments', () => {
  test('removes by id', () => {
    expect(removeComments([comment('1'), comment('2'), comment('3')], ['1', '3'])).toEqual([
      comment('2'),
    ]);
  });
});

describe('buildThreads', () => {
  test('nests replies under their top-level comment', () => {
    const threads = buildThreads([
      comment('1'),
      comment('2'),
      comment('3', { parentId: '1' }),
      comment('4', { parentId: '1' }),
    ]);

    expect(threads.map(({ id, replies }) => [id, replies.map((reply) => reply.id)])).toEqual([
      ['1', ['3', '4']],
      ['2', []],
    ]);
  });
});

describe('isOpenThread', () => {
  test('is true for open comments only', () => {
    expect(isOpenThread(comment('1'))).toBe(true);
    expect(isOpenThread(comment('1', { status: 'resolved' }))).toBe(false);
    expect(isOpenThread(comment('1', { status: 'applied' }))).toBe(false);
  });
});
