# T10 · Private development workspaces

## Try it

Open an empty project folder, select Auto, and send **Build an expense tracker using React and SQLite**. Approve the private workspace. On a cache miss, Rivytt asks separately before fetching the pinned public archives. Add expenses in the preview. Use **Restart API** in Browser, reload the preview, and inspect the saved list and total. Edit the React component in the private editor to see the preview reload. The project folder stays empty.

For an existing project, open Browser and choose **Start React and Express**. The approved structure uses one root lockfile, a frontend entry at src/main.jsx and index.html loading ./app.js, an Express entry at server.cjs, and optional local packages under packages. A local package can export one source entry as an @workspace import. The included fixture uses a separate totals package. In internal.27 the root npm v3 lock can declare `packages/*` or list the approved package folders explicitly. Each local link must resolve to its own in-tree package. The public dependency closure must match the reviewed lock.

## Limits

| Area | Qualified profile |
| --- | --- |
| Dependencies | Reviewed React and Express npm lock plus Rivytt's existing Vite lock. Verified public npm archives with a 48 MiB aggregate cap. Offline installation uses archive extraction without package lifecycle scripts. |
| Sources | Up to 32 tracked source files, 16 KiB each, with 160 KiB of combined inputs. Up to eight dependency-free local packages. |
| Build and preview | One production JS bundle up to 280 KiB, linked root stylesheet, and private JSON expense endpoint. Saved source edits reload the preview. |
| Runtime | Frontend and API use separate loopback ports inside one isolated Docker container. The profile retains one CPU, 256 MiB memory, 32 PIDs, and 16 MiB workspace scratch. No host mounts or ports. |
| Data and lifetime | SQLite survives API restart and preview reload inside the lease. Stop, revoke, or expiry discards the database. Ten-minute lease with one explicit renewal and a 20-minute hard maximum. Two separate workspaces can run concurrently. |

## Internal.27 profiles

- **Next.js Pages.** Open a local task and select **Browser**, then **Start Next.js Pages**. An empty folder uses the built-in counter. Existing projects use the supplied Next.js 16.5.3 lock and `pages/index.jsx`. A save builds a new offline static export. This profile supports a single Pages route, local JS/JSX and CSS. SSR, App Router, API routes, custom config, and package-manager scripts are outside this profile. The Docker envelope is one CPU, 768 MiB memory, 64 PIDs, 64 MiB workspace scratch, and 448 MiB tools scratch. Cache preparation permits up to 136 MiB of pinned archives. The build gets 62 seconds. The preview receives at most 24 JS, CSS and HTML assets, with 280 KiB per asset and 1 MiB total.
- **Native Vite HMR.** For the pinned TypeScript starter, select **Browser**, then **Start Vite with HMR**. Vite emits native module and CSS updates, and its browser client handles them. The preview bridge carries only bounded updates for `main.ts` and `styles.css`. An accepted module edit keeps the document alive. Edits outside that boundary reload the preview. React Fast Refresh remains outside the qualified profile. React and Express still rebuild the bundle when source changes.
- **Multiple terminals.** Open **Terminal** while a React and Express or Next.js workspace runs. Select **Add terminal**. Both shells share the private filesystem. Output, input, resize and close are scoped to the selected shell. The second shell can close independently. Stopping the workspace removes both. One workspace lease and its resource limits cover both shells.

Private builds use the pinned Linux Docker image with no network, host mounts, published ports or inherited account credentials. Source size limits stay at 32 files, 16 KiB each and 160 KiB combined for React and Express and Next.js. The TypeScript starter keeps its existing 8 KiB per file bound. The React and Express and Next.js leases can renew once within their 20-minute maximum. Arbitrary dependency graphs, package managers and lifecycle scripts remain outside the qualification.

## Internal.27 verification

- The installed Windows build passed all five visible scenarios. The empty expense tracker retained its data after an API restart and an edit. A second expense tracker used an npm workspace lock and kept independent data. In its Terminal tab, two shells shared a fixture file and closing the second shell preserved the first and the preview.
- The Vite demo changed a TypeScript module and CSS while its click count stayed at 1 and the page kept the same document. The Next.js demo hydrated the exported page and incremented its React counter. Both used isolated preview origins.
- All 17 targeted tests passed with Docker enabled. The suite covered cache misses, pinned integrity, install consent, rejected workspace links, byte-identical Next.js exports across clean containers, preview asset restrictions, private port collisions, lease expiry and renewal, and shell isolation and cleanup. The native HMR test passed again after the browser demo exposed a Vite cache-busting timestamp that needed normalization. Typecheck, renderer build, and release audit passed. The existing renderer chunk-size warning persists.
- The installed release manifest SHA-256 is D36FC08B520EFD7D5E7596923AF8FF441B6A43CF4D8C9E266EE51757B0194236. The receipt and five captures are in `%LOCALAPPDATA%/Temp/rivytt-t10-evidence-27b`. The installer used `-NoShortcuts`. The demos used disposable fixtures, zero subscription calls, and no API key. IPShakti was untouched.

See the [Next.js static export guide](https://nextjs.org/docs/app/guides/static-exports) and [Vite HMR API](https://vite.dev/guide/api-hmr).

## Internal.26 verification

- The installed desktop demo started from an empty folder, saved two expenses, restarted Express, and showed the same list and 15.00 total after a React edit. The second run loaded an existing project with a local totals package, retained its 21.05 total after restart, and showed an isolated database. Owner files stayed untouched. Revoking the second task's context closed its preview and stopped its lease.
- All 26 targeted tests passed with Docker enabled. They covered cold-cache denial, offline builds from the approved lock, byte-identical JS across fresh leases, corrupt archives, custom scripts and locks, source limits, isolated data, concurrent leases, both private port collision paths, stale source edits, renewal, and cleanup. The installed workbench smoke, typecheck, renderer build, and command schema generation passed. The existing renderer chunk warning remains.
- The first runtime attempt hit the process ceiling. The final build restricts worker pools and compiles React for production without increasing the existing Docker ceiling.
- Screenshots and the installed demo receipt are in .desktop/t10-installed-bdd3ea2c. The installed manifest SHA-256 is 843FE18B9D0E10AEFBFF4F32FBA661F4EEF13A42E717EF4FA1968D38F3C816F5. Existing shortcuts remain in place. All demos used disposable fixtures, zero model calls, and no API key. IPShakti stayed outside the work.

Runtime references are the [Vite JavaScript API](https://vite.dev/guide/api-javascript.html), [Express API](https://expressjs.com/en/5x/api/), and [Node SQLite API](https://nodejs.org/api/sqlite.html).
