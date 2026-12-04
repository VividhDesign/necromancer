import { Link, NavLink, Outlet, ScrollRestoration, isRouteErrorResponse, useRouteError } from 'react-router';
import type { ReactNode } from 'react';

const navCls = ({ isActive }: { isActive: boolean }) =>
  `rounded px-1 transition-colors hover:text-bone ${isActive ? 'text-amber' : 'text-ash'}`;

function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="fog" aria-hidden="true" />
      <div className="fog two" aria-hidden="true" />
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="border-b border-bone/10 bg-obsidian/70 backdrop-blur-sm">
          <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Link to="/" className="flicker font-display text-2xl font-semibold tracking-wide text-bone">
              Necromancer
            </Link>
            <ul className="flex gap-6 text-sm">
              <li><NavLink to="/sandbox" className={navCls}>Sandbox</NavLink></li>
              <li><NavLink to="/about" className={navCls}>About</NavLink></li>
            </ul>
          </nav>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 outline-none">
          {children}
        </main>
        <footer className="border-t border-bone/10 py-6 text-center text-xs text-ash">
          <p>Built for Kiroween 2026. Data from GitHub, the npm registry, OSV.dev and endoflife.date. Nothing you enter is stored.</p>
        </footer>
      </div>
    </>
  );
}

export function Layout() {
  return (
    <Shell>
      <Outlet />
      <ScrollRestoration />
    </Shell>
  );
}

export function RouteError() {
  const err = useRouteError();
  const msg = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : 'Something broke on our side.';
  return (
    <Shell>
      <div className="mx-auto max-w-xl py-20 text-center">
        <h1 className="font-display text-4xl text-bone">The ritual failed</h1>
        <p className="mt-4 text-ash">{msg}</p>
        <Link to="/" className="mt-8 inline-block rounded-md border border-amber/60 px-5 py-2 text-amber hover:bg-amber/10">Back to the graveyard gate</Link>
      </div>
    </Shell>
  );
}
