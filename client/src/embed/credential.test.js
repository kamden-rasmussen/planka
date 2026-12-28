import {
  CREDENTIAL_GLOBAL,
  clearCredential,
  getAuthHeaders,
  getCredential,
  takeCredential,
} from './credential';

afterEach(clearCredential);

test('takes an API key once and deletes the global', () => {
  const target = { [CREDENTIAL_GLOBAL]: { apiKey: 'key' } };

  expect(takeCredential(target)).toEqual({ apiKey: 'key' });
  expect(CREDENTIAL_GLOBAL in target).toBe(false);
  expect(takeCredential(target)).toEqual({ apiKey: 'key' });
  expect(getAuthHeaders('session')).toEqual({ 'X-API-Key': 'key' });
});

test('sends a token of the app as a bearer token', () => {
  takeCredential({ [CREDENTIAL_GLOBAL]: { accessToken: 'token' } });

  expect(getAuthHeaders('session')).toEqual({ Authorization: 'Bearer token' });
});

test('uses the session token without a credential', () => {
  takeCredential({});

  expect(getCredential()).toBeNull();
  expect(getAuthHeaders('session')).toEqual({ Authorization: 'Bearer session' });
});

test.each([null, 'key', {}, { apiKey: '' }, { apiKey: 1 }])('ignores %p', (value) => {
  const target = { [CREDENTIAL_GLOBAL]: value };

  expect(takeCredential(target)).toBeNull();
  expect(CREDENTIAL_GLOBAL in target).toBe(false);
});
