import type { NodeCycle, NpmPackageDoc, NpmVersionInfo, OsvVuln, World } from '../model/index.js';
import cycles from '../../../sources/src/data/nodejs-eol.json';

export const NOW = new Date('2026-12-04T00:00:00Z');
export const CYCLES = cycles as NodeCycle[];

export function doc(name: string, versions: (string | [string, Partial<NpmVersionInfo>])[], latest?: string): NpmPackageDoc {
  const v: Record<string, NpmVersionInfo> = {};
  for (const x of versions) {
    const [ver, extra] = typeof x === 'string' ? [x, {}] : x;
    v[ver] = { version: ver, ...extra };
  }
  const keys = Object.keys(v);
  return { name, distTags: { latest: latest ?? keys[keys.length - 1]! }, versions: v };
}

export const LODASH_VULN: OsvVuln = { id: 'GHSA-p6mc-m468-83gw', aliases: ['CVE-2020-8203'], summary: 'Prototype pollution in lodash', severity: 'HIGH',
  affected: [{ package: 'lodash', ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.19' }] }] }] };

export function oldWorld(): World {
  return {
    schemaVersion: 1,
    fetchedAt: NOW.toISOString(),
    repo: { owner: 'acme', name: 'old-app', fullName: 'acme/old-app', description: null, defaultBranch: 'master', createdAt: '2015-03-01T00:00:00Z',
      pushedAt: '2019-06-01T00:00:00Z', archived: false, stars: 1234, license: 'MIT', htmlUrl: 'https://github.com/acme/old-app' },
    files: {
      packageJson: '{\n  "name": "old-app",\n  "version": "1.0.0",\n  "dependencies": {\n    "request": "^2.88.0",\n    "lodash": "4.17.4",\n    "express": "^4.16.0"\n  },\n  "devDependencies": {\n    "node-sass": "^4.12.0",\n    "mocha": "^5.0.0"\n  }\n}\n',
      nvmrc: null, nodeVersion: null, travisYml: 'language: node_js\nnode_js:\n  - "8"\n  - "10"\n', hasGithubActions: false, hasOtherCi: false, lockfile: null,
    },
    packages: {
      request: doc('request', [['2.88.0', { deprecated: 'request has been deprecated' }], ['2.88.2', { deprecated: 'request has been deprecated' }]]),
      lodash: doc('lodash', ['4.17.4', '4.17.15', '4.17.19', '4.17.21']),
      express: doc('express', ['4.16.0', '4.17.1', '4.21.2', '5.0.0', '5.1.0']),
      'node-sass': doc('node-sass', [['4.12.0', { deprecated: 'Node Sass is no longer supported' }], ['9.0.0', { deprecated: 'Node Sass is no longer supported' }]]),
      sass: doc('sass', ['1.69.0', '1.80.0']),
      mocha: doc('mocha', ['5.0.0', '5.2.0', '6.0.0', '7.0.0', '8.0.0', '10.0.0', '11.0.0']),
    },
    vulns: { lodash: [LODASH_VULN] },
    nodeCycles: CYCLES,
    warnings: [],
  };
}
