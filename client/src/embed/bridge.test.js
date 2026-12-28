import { createBridge } from './bridge';

test('posts JSON to the app', () => {
  const postMessage = jest.fn();
  const bridge = createBridge({ ReactNativeWebView: { postMessage } });

  bridge.post({ type: 'hello', protocol: 1 });

  expect(postMessage).toHaveBeenCalledWith('{"type":"hello","protocol":1}');
  expect(bridge.isInApp()).toBe(true);
});

test('posting in a browser does nothing', () => {
  const bridge = createBridge({});

  expect(() => bridge.post({ type: 'hello' })).not.toThrow();
  expect(bridge.isInApp()).toBe(false);
});

test('queues messages until listened to, then delivers them in order', () => {
  const bridge = createBridge({});
  const listener = jest.fn();

  bridge.receive({ type: 'close' });
  bridge.receive('{"type":"close","force":true}');
  const unlisten = bridge.listen(listener);

  expect(listener.mock.calls).toEqual([[{ type: 'close' }], [{ type: 'close', force: true }]]);

  unlisten();
  bridge.receive({ type: 'close' });

  expect(listener).toHaveBeenCalledTimes(2);
});

test('ignores what is not a message', () => {
  const bridge = createBridge({});
  const listener = jest.fn();
  bridge.listen(listener);

  [undefined, null, 'nonsense', 5, {}].forEach(bridge.receive);

  expect(listener).not.toHaveBeenCalled();
});
