import { getContentSecurityPolicy } from './csp';

test('allows own scripts and the own server, over its socket too', () => {
  expect(getContentSecurityPolicy({ protocol: 'https:', host: 'a.example:8' })).toBe(
    "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' wss://a.example:8",
  );
  expect(getContentSecurityPolicy({ protocol: 'http:', host: 'b' })).toContain('ws://b');
});
