import {
  LoadStatuses,
  canRetry,
  getBanner,
  getErrorMessageCode,
  getLoadErrorStatus,
  getPageStatus,
  getSaveStatus,
} from './state';

test.each([
  [{ code: 'E_UNAUTHORIZED' }, LoadStatuses.UNAUTHORIZED],
  [{ code: 'E_FORBIDDEN' }, LoadStatuses.FORBIDDEN],
  [{ code: 'E_NOT_FOUND' }, LoadStatuses.NOT_FOUND],
  [{ code: 'E_MISSING_OR_INVALID_PARAMS' }, LoadStatuses.NOT_FOUND],
  [{ code: 'E_TIMEOUT' }, LoadStatuses.OFFLINE],
  [new TypeError('Failed to fetch'), LoadStatuses.OFFLINE],
  [new SyntaxError('Unexpected token <'), LoadStatuses.OFFLINE],
  [{ code: 'E_UNKNOWN' }, LoadStatuses.FAILED],
  [undefined, LoadStatuses.FAILED],
])('load error %p is %s', (error, status) => {
  expect(getLoadErrorStatus(error)).toBe(status);
});

test('only terminal states are reported to the app', () => {
  expect(getErrorMessageCode(LoadStatuses.UNAUTHORIZED)).toBe('unauthorized');
  expect(getErrorMessageCode(LoadStatuses.DELETED)).toBe('not_found');
  expect(getErrorMessageCode(LoadStatuses.FAILED)).toBe('failed');
  expect(getErrorMessageCode(LoadStatuses.LOADING)).toBeNull();
  expect(getErrorMessageCode(LoadStatuses.OFFLINE)).toBeNull();
});

test('tells a deleted page from one that cannot be read', () => {
  expect(getPageStatus({ hasPage: false, canRead: false })).toBe(LoadStatuses.DELETED);
  expect(getPageStatus({ hasPage: true, canRead: false })).toBe(LoadStatuses.NOT_FOUND);
  expect(getPageStatus({ hasPage: true, canRead: true })).toBe(LoadStatuses.LOADED);
});

test('shows the most important banner', () => {
  expect(getBanner({ isDisconnected: true, canWrite: false, hasLostChanges: true })).toBe(
    'changesLost',
  );
  expect(getBanner({ isDisconnected: true, canWrite: false })).toBe('reconnecting');
  expect(getBanner({ isDisconnected: false, canWrite: false })).toBe('viewOnly');
  expect(getBanner({ isDisconnected: false, canWrite: true })).toBeNull();
});

test('says when offline changes are not saved yet', () => {
  expect(getSaveStatus({ isDisconnected: true, hasUnsentChanges: true })).toBe('notSaved');
  expect(getSaveStatus({ isDisconnected: true, hasUnsentChanges: false })).toBe('offline');
  expect(getSaveStatus({ isDisconnected: false, saveState: 'saving' })).toBe('saving');
});

test('offers to try again only when that can help', () => {
  expect(Object.values(LoadStatuses).filter(canRetry)).toEqual(['offline', 'failed']);
});
