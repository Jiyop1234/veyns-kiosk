// VEYNS Admin, Logs: how many table rows fit in a panel (Step L2c).
// The panels never scroll, so each one measures the space it has and shows exactly that many rows per page.
import { useEffect, useRef, useState } from 'react';
import { rowsThatFit } from './admin-logs-calc';

export function useFitRows(headPx: number, rowPx: number, fallback: number = 4) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => setSize(rowsThatFit(el.clientHeight, headPx, rowPx));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [headPx, rowPx]);
  return { ref, size };
}
