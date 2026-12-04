import { useEffect } from 'react';
import { Link } from 'react-router';

export function NotFound() {
  useEffect(() => { document.title = 'Not found — Necromancer'; }, []);
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <p className="font-display text-7xl text-amber/70">404</p>
      <h1 className="mt-2 font-display text-4xl text-bone">This grave is empty</h1>
      <p className="mt-4 text-ash">Nothing is buried at this address.</p>
      <Link to="/" className="mt-8 inline-block rounded-md border border-amber/60 px-5 py-2 text-amber hover:bg-amber/10">Back to the gate</Link>
    </div>
  );
}
