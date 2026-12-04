---
inclusion: manual
---
# Book of the Dead

Known dead npm packages and their replacements (`packages/core/src/data/book.json`).

| Dead package | Kind (pre-verify) | Replacement | Guide (short) |
|---|---|---|---|
| request, request-promise, request-promise-native | deprecated | — (remove) | Use built-in `fetch` (Node 18+); `res.json()` for JSON |
| node-sass | deprecated | sass | Dart Sass; `/` division → `math.div` |
| tslint | deprecated | eslint | Add typescript-eslint; port tslint.json rules; delete tslint.json |
| babel-eslint | deprecated | @babel/eslint-parser | Change `parser` in the ESLint config |
| node-uuid | deprecated | uuid | `import { v4 } from 'uuid'` |
| istanbul | deprecated | nyc | The registry notice points to nyc |
| coffee-script | deprecated | coffeescript | Renamed package |
| jade | deprecated | pug | Renamed; syntax mostly the same |
| gulp-util | deprecated | — (remove) | Use the standalone helpers named in its deprecation notice |
| phantomjs-prebuilt | deprecated | puppeteer | Headless Chrome instead of PhantomJS |
| uglify-es | deprecated | terser | Maintained fork, same API |
| popper.js | deprecated | @popperjs/core | v2 API: `createPopper` |
| @babel/polyfill | deprecated | core-js | Import `core-js/stable` |
| circular-json | deprecated | flatted | `stringify`/`parse` from flatted |
| node-pre-gyp | deprecated | @mapbox/node-pre-gyp | Scoped package is maintained |
| sourcemap-codec | deprecated | @jridgewell/sourcemap-codec | Same API |
| rollup-plugin-babel / -node-resolve / -commonjs | deprecated | @rollup/plugin-babel / -node-resolve / -commonjs | Scoped plugins |
| xmldom | deprecated | @xmldom/xmldom | Moved to a scope |
| left-pad | deprecated | — (remove) | `String.prototype.padStart` |
| querystring | deprecated | — (remove) | Built-in `node:querystring` or `URLSearchParams` |
| crypto | deprecated | — (remove) | Built-in `node:crypto` |
| babel-preset-es2015 | deprecated | @babel/preset-env | Part of the Babel 6 → 7 move |
| text-encoding | deprecated | — (remove) | Global `TextEncoder` / `TextDecoder` |
| moment, bower, enzyme, node-fetch, react-scripts | legacy | — | Advice only (dayjs/date-fns; npm; Testing Library; built-in fetch; Vite) |

**Never in the Book** (the registry alone decides for these): lodash, underscore, async, express, body-parser, jquery, chalk, debug, glob, mkdirp, rimraf, uuid, axios, commander, yargs, mocha, chai, webpack.
