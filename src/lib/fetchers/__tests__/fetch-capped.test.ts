import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchCapped } from '../fetch-capped';
import { MAX_FEED_BYTES } from '../../config';

afterEach(() => vi.unstubAllGlobals());

describe('fetchCapped', () => {
  it('passes a normal response through unchanged', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ a: 1 })));

    const res = await fetchCapped('https://example.com/feed');

    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ a: 1 });
  });

  it('keeps the status of an error response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('no', { status: 503 })));
    expect((await fetchCapped('https://example.com/feed')).status).toBe(503);
  });

  it('stops reading a body that never ends', async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(endless)));

    const res = await fetchCapped('https://example.com/feed');

    await expect(res.text()).rejects.toThrow('https://example.com/feed is larger than');
    expect(sent).toBeLessThan(MAX_FEED_BYTES + 5 * chunk.byteLength);
  });
});
