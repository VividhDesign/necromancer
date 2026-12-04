import { useEffect } from 'react';
import { Link } from 'react-router';

export function About() {
  useEffect(() => { document.title = 'About — Necromancer'; }, []);
  return (
    <article className="mx-auto max-w-3xl space-y-6 text-bone/90">
      <h1 className="font-display text-5xl font-semibold text-bone">About Necromancer</h1>
      <p>Thousands of useful JavaScript projects stop installing because the world around them moved on: Node versions reach end of life, packages get deprecated, Travis CI shut its free tier, and old dependencies collect known vulnerabilities. Necromancer is a coroner for those repos, and then a necromancer.</p>
      <h2 className="font-display text-3xl text-amber">What it does</h2>
      <ol className="list-decimal space-y-2 pl-6">
        <li><strong>Autopsy.</strong> Reads the repo's package.json, Node version files and CI config from GitHub, each dependency's history from the npm registry, known vulnerabilities from OSV.dev, and Node release dates from endoflife.date.</li>
        <li><strong>Death certificate.</strong> A death score from 0 (alive) to 100 (dead), built from seven weighted factors, with a cause of death and the evidence behind every finding.</li>
        <li><strong>Resurrection plan.</strong> Five phases: prepare the body (runtime, CI, lockfile), exorcise (dead packages, the smallest version that fixes each vulnerability), heal (upgrades within a release line), raise the bones (breaking upgrades, one at a time) and breathe (build and test). It never downgrades. Anything it cannot fix safely goes to quarantine for a human.</li>
        <li><strong>Kiro spec and kit.</strong> Requirements in EARS form, a design and a task list where every task traces to a finding, plus a steering file and a verify hook. Unzip the kit at the repo root and let Kiro do the work, one verified task at a time.</li>
      </ol>
      <h2 className="font-display text-3xl text-amber">What it does not do</h2>
      <ul className="list-disc space-y-2 pl-6">
        <li>It does not run your code or open pull requests. It reads public data and writes a plan.</li>
        <li>It reads direct dependencies only (up to 150), not the whole lockfile tree.</li>
        <li>It stores nothing. Live autopsies are cached for a few minutes, then forgotten.</li>
      </ul>
      <h2 className="font-display text-3xl text-amber">Rate limits</h2>
      <p>Live autopsies call the GitHub API, which allows a limited number of requests per hour. If the spirits are tired, open a featured grave or use the <Link to="/sandbox" className="text-amber underline">sandbox</Link>, which needs no GitHub calls.</p>
    </article>
  );
}
