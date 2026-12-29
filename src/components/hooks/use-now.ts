import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * Clock for time-dependent rendering. The CDN can serve HTML that is minutes
 * old, so the first render has to use the time the server rendered at; reading
 * the browser clock there breaks hydration. It syncs right after.
 */
export function useNow(renderedAt: number): [number, Dispatch<SetStateAction<number>>] {
  const [now, setNow] = useState(renderedAt);

  useEffect(() => {
    const sync = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(sync);
  }, []);

  return [now, setNow];
}
