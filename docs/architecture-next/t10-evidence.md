# T10 · Private React and Express profile

## Try it

Open an empty project folder, select Auto, and send **Build an expense tracker using React and SQLite**. Approve the private workspace. On a cache miss, Rivytt asks separately before fetching the pinned public archives. Add expenses in the preview. Use **Restart API** in Browser, reload the preview, and inspect the saved list and total. Edit the React component in the private editor to see the preview reload. The project folder stays empty.

For an existing project, open Browser and choose **Start React and Express**. The approved structure uses one root lockfile, a frontend entry at src/main.jsx and index.html loading ./app.js, an Express entry at server.cjs, and optional local packages under packages. A local package can export one source entry as an @workspace import. The included fixture uses a separate totals package.

## Limits

| Area | Qualified profile |
| --- | --- |
| Dependencies | Reviewed React and Express npm lock plus Rivytt's existing Vite lock. Verified public npm archives with a 48 MiB aggregate cap. Offline installation uses archive extraction without package lifecycle scripts. |
| Sources | Up to 32 tracked source files, 16 KiB each, with 160 KiB of combined inputs. Up to eight dependency-free local packages. |
| Build and preview | One production JS bundle up to 280 KiB, linked root stylesheet, and private JSON expense endpoint. Saved source edits reload the preview. |
| Runtime | Frontend and API use separate loopback ports inside one isolated Docker container. The profile retains one CPU, 256 MiB memory, 32 PIDs, and 16 MiB workspace scratch. No host mounts or ports. |
| Data and lifetime | SQLite survives API restart and preview reload inside the lease. Stop, revoke, or expiry discards the database. Ten-minute lease with one explicit renewal and a 20-minute hard maximum. Two separate workspaces can run concurrently. |

Next.js, general package-manager workspaces, arbitrary lockfiles and scripts, external assets, and native hot module replacement remain unqualified. This profile reloads the private document when its bundle changes. It provides one terminal per task and keeps SQLite within the lease. It does not apply the starter to an owner folder.


## Internal.26 verification

- The installed desktop demo started from an empty folder, saved two expenses, restarted Express, and showed the same list and 15.00 total after a React edit. The second run loaded an existing project with a local totals package, retained its 21.05 total after restart, and showed an isolated database. Owner files stayed untouched. Revoking the second task's context closed its preview and stopped its lease.
- All 26 targeted tests passed with Docker enabled. They covered cold-cache denial, offline builds from the approved lock, byte-identical JS across fresh leases, corrupt archives, custom scripts and locks, source limits, isolated data, concurrent leases, both private port collision paths, stale source edits, renewal, and cleanup. The installed workbench smoke, typecheck, renderer build, and command schema generation passed. The existing renderer chunk warning remains.
- The first runtime attempt hit the process ceiling. The final build restricts worker pools and compiles React for production without increasing the existing Docker ceiling.
- Screenshots and the installed demo receipt are in .desktop/t10-installed-bdd3ea2c. The installed manifest SHA-256 is 843FE18B9D0E10AEFBFF4F32FBA661F4EEF13A42E717EF4FA1968D38F3C816F5. Existing shortcuts remain in place. All demos used disposable fixtures, zero model calls, and no API key. IPShakti stayed outside the work.

Runtime references are the [Vite JavaScript API](https://vite.dev/guide/api-javascript.html), [Express API](https://expressjs.com/en/5x/api/), and [Node SQLite API](https://nodejs.org/api/sqlite.html).
