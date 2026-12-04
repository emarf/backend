import { createCachedLoader } from '../../../exercises/10-load/05-single-flight';
import { sleep } from './helpers';

// A slow load that counts its calls
function slowLoad(fail = false) {
  const calls: string[] = [];
  const load = async (key: string) => {
    calls.push(key);
    await sleep(20);
    if (fail) throw new Error('the database is down');
    return `value of ${key} #${calls.length}`;
  };
  return { calls, load };
}

describe('05 · Single flight', () => {
  it('serves a cached value without loading again', async () => {
    const { calls, load } = slowLoad();
    const get = createCachedLoader(load);
    expect(await get('a')).toBe('value of a #1');
    expect(await get('a')).toBe('value of a #1');
    expect(calls).toEqual(['a']);
  });

  it('loads once for 100 requests that miss at the same time', async () => {
    const { calls, load } = slowLoad();
    const get = createCachedLoader(load);
    const values = await Promise.all(
      Array.from({ length: 100 }, () => get('a')),
    );
    expect(calls).toEqual(['a']);
    expect(new Set(values)).toEqual(new Set(['value of a #1']));
  });

  it('loads every key on its own', async () => {
    const { calls, load } = slowLoad();
    const get = createCachedLoader(load);
    await Promise.all([get('a'), get('b'), get('a'), get('b')]);
    expect(calls.sort()).toEqual(['a', 'b']);
  });

  it('loads again after the TTL', async () => {
    const { calls, load } = slowLoad();
    let now = 0;
    const get = createCachedLoader(load, { ttlMs: 1000, now: () => now });
    await get('a');
    now = 999;
    await get('a');
    now = 1001;
    expect(await get('a')).toBe('value of a #2');
    expect(calls).toEqual(['a', 'a']);
  });

  it('shares a failure with the requests waiting for it, and does not cache it', async () => {
    const failing = slowLoad(true);
    const working = slowLoad();
    let broken = true;
    const get = createCachedLoader((key) =>
      broken ? failing.load(key) : working.load(key),
    );

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => get('a')),
    );
    expect(results.map((r) => r.status)).toEqual(Array(5).fill('rejected'));
    expect(failing.calls).toEqual(['a']);

    broken = false;
    expect(await get('a')).toBe('value of a #1');
  });
});
