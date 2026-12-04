import { useCallback, useEffect, useState } from 'react';

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2400);
    return () => clearTimeout(t);
  }, [msg]);
  const show = useCallback((m: string) => setMsg(m), []);
  const node = (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center">
      {msg && <span className="rounded-md border border-amber/50 bg-charcoal px-4 py-2 text-sm text-bone shadow-xl">{msg}</span>}
    </div>
  );
  return { show, node };
}
