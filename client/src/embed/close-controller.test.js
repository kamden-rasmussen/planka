import { createCloseController } from './close-controller';

const setup = (options = {}) => {
  const calls = [];
  const states = [];

  const controller = createCloseController({
    save: jest.fn(() => Promise.resolve(true)),
    leave: jest.fn(() => {
      calls.push('leave');
      return Promise.resolve();
    }),
    post: (message) => calls.push(message),
    onStateChange: (state) => states.push(state),
    ...options,
  });

  return { controller, calls, states };
};

const closed = (saved) => ({ type: 'closed', saved });

afterEach(() => {
  jest.useRealTimers();
});

test('saves, leaves and only then answers', async () => {
  const { controller, calls, states } = setup();

  await controller.receive({ type: 'close' });

  expect(calls).toEqual(['leave', closed(true)]);
  expect(states).toEqual(['closing', 'closed']);
});

test('stays joined and usable when it cannot save, and can try again', async () => {
  const save = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const { controller, calls, states } = setup({ save });

  await controller.receive({ type: 'close' });

  expect(calls).toEqual([closed(false)]);
  expect(states).toEqual(['closing', 'open']);

  await controller.receive({ type: 'close' });

  expect(calls).toEqual([closed(false), 'leave', closed(true)]);
});

test('gives up after the timeout', async () => {
  jest.useFakeTimers();
  const { controller, calls } = setup({ save: () => new Promise(() => {}), timeout: 6000 });

  const promise = controller.receive({ type: 'close' });
  await jest.advanceTimersByTimeAsync(5999);
  expect(calls).toEqual([]);

  await jest.advanceTimersByTimeAsync(1);
  await promise;

  expect(calls).toEqual([closed(false)]);
});

test('a failed save is not saved', async () => {
  const { controller, calls } = setup({ save: () => Promise.reject(new Error()) });

  await controller.receive({ type: 'close' });

  expect(calls).toEqual([closed(false)]);
});

test('force leaves at once, also while a close is waiting', async () => {
  let resolveSave;
  const save = () =>
    new Promise((resolve) => {
      resolveSave = resolve;
    });
  const { controller, calls } = setup({ save });

  const promise = controller.receive({ type: 'close' });
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  controller.receive({ type: 'close', force: true });

  expect(calls).toEqual(['leave', closed(false)]);

  resolveSave(true);
  await promise;

  expect(calls).toEqual(['leave', closed(false)]);
});

test('ignores a second close while closing, and repeats the answer once closed', async () => {
  const { controller, calls } = setup();

  const first = controller.receive({ type: 'close' });
  controller.receive({ type: 'close' });
  await first;
  await controller.receive({ type: 'close' });

  expect(calls).toEqual(['leave', closed(true), closed(true)]);
});

test('ignores other messages', async () => {
  const { controller, calls } = setup();

  await controller.receive({ type: 'open' });

  expect(calls).toEqual([]);
});

test('saves only once the blur has settled', async () => {
  const order = [];
  const { controller } = setup({
    blur: () => order.push('blur'),
    settle: () => Promise.resolve().then(() => order.push('settled')),
    save: () => {
      order.push('save');
      return Promise.resolve(true);
    },
  });

  await controller.receive({ type: 'close' });

  expect(order).toEqual(['blur', 'settled', 'save']);
});

test('saving and leaving share the time, leaving keeps at least a second', async () => {
  jest.useFakeTimers();
  const save = () =>
    new Promise((resolve) => {
      setTimeout(() => resolve(true), 5900);
    });
  const { controller, calls } = setup({ save, leave: () => new Promise(() => {}) });

  controller.receive({ type: 'close' });
  await jest.advanceTimersByTimeAsync(5900 + 999);
  expect(calls).toEqual([]);

  await jest.advanceTimersByTimeAsync(1);
  expect(calls).toEqual([closed(true)]);
});
