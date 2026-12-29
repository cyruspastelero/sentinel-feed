import { MAX_FEED_BYTES } from '../config';

/**
 * `fetch` that fails once the body passes MAX_FEED_BYTES. Every fetcher reads
 * its whole response into memory, so a broken or hostile upstream could
 * otherwise take the cron down, and the other sources with it. Counts bytes as
 * they arrive, because Content-Length can be missing or wrong.
 */
export async function fetchCapped(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (!res.body) return res;

  let received = 0;
  const limit = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > MAX_FEED_BYTES) {
        controller.error(new Error(`${url} is larger than ${MAX_FEED_BYTES} bytes`));
        return;
      }
      controller.enqueue(chunk);
    },
  });

  return new Response(res.body.pipeThrough(limit), {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}
