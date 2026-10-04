import { useCallback, useEffect, useRef } from 'react';
import { createFrameCoalescer, type FrameCoalescer } from '../utils/frameCoalescer';

export function useFrameCoalescer<T>(emit: (value: T) => void) {
  const emitRef = useRef(emit);
  const coalescerRef = useRef<FrameCoalescer<T> | null>(null);
  emitRef.current = emit;

  useEffect(() => {
    const coalescer = createFrameCoalescer<T>(value => emitRef.current(value));
    coalescerRef.current = coalescer;

    return () => {
      coalescer.dispose();
      if (coalescerRef.current === coalescer) coalescerRef.current = null;
    };
  }, []);

  const schedule = useCallback((value: T) => {
    const coalescer = coalescerRef.current;
    if (coalescer) coalescer.schedule(value);
    else emitRef.current(value);
  }, []);

  const flush = useCallback(() => {
    coalescerRef.current?.flush();
  }, []);

  return { schedule, flush };
}
