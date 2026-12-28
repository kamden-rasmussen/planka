import { isSafeUrl, isScriptUrl } from './safe-url';

/* eslint-disable no-script-url */
test.each([
  'http://example.com',
  'HTTPS://example.com/a?b=javascript:1',
  'mailto:a@example.com',
  'tel:+123',
  '/cards/1',
  'cards/1',
  '//example.com/x',
  '#section',
  '?q=a:b',
  './javascript:1',
  '',
])('allows %p', (url) => {
  expect(isSafeUrl(url)).toBe(true);
});

test.each([
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  '  javascript:alert(1)',
  '\u0001\u001fjavascript:alert(1)',
  'java\tscr\nipt:alert(1)',
  'javascript\r:alert(1)',
  'vbscript:x',
  'data:text/html,<script>1</script>',
  'file:///etc/passwd',
  'blob:http://example.com/1',
  'intent://x',
  ['javascript:alert(1)'],
  null,
  undefined,
])('refuses %p', (url) => {
  expect(isSafeUrl(url)).toBe(false);
});

test('tells the schemes apart', () => {
  expect(isScriptUrl(' JavaScript:1')).toBe(true);
  expect(isScriptUrl('data:text/html,1')).toBe(true);
  expect(isScriptUrl('blob:http://example.com/1')).toBe(false);
});
