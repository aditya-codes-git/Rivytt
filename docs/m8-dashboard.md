# M8 localhost dashboard

Run this fixture from Rivytt with Node.js 26.

```powershell
$root = Join-Path $PWD ".m8/demo-$([guid]::NewGuid().ToString('N'))"
$db = Join-Path $root jobs.sqlite
node src/cli.ts schedule submit --db $db --policy fixtures/m1/policy.json --plan fixtures/m1/schedule.json
node src/cli.ts dashboard --db $db --local-only
```

Open the URL printed by Rivytt. The default is [http://127.0.0.1:4178](http://127.0.0.1:4178). Select a run and choose **Run**. Use **Pause** to stop new claims while active checks finish. **Resume** releases the pause and dispatches eligible work. **Cancel run** fences unfinished work and requests termination.

Open one Git run with `node src/cli.ts dashboard --state <directory>`. Use its task inspector to read the candidate diff and submit an independent review. The integration panel shows conflicts, final evidence, and decisions. Approval is bound to the exact verified commit. Use **Run** after approval to complete private publication.

The dashboard binds to numeric IPv4 loopback. It rejects unexpected Host and Origin headers. Browser mutations require the same-origin control token. The CLI selects the only database or Git state the server can access. Run, attempt, and task identifiers select journal records. The API accepts no filesystem paths, shell commands, provider credentials, or remote actions.

| API | Purpose |
| --- | --- |
| `GET /api/session` | Same-origin session and mode |
| `GET /api/runs?before=<cursor>` | Paginated run history |
| `GET /api/runs/<run>` | Current DAG, state, lease timing, evidence, resources and Git metadata |
| `GET /api/runs/<run>/events?after=<sequence>` | Server-sent journal events. `Last-Event-ID` takes precedence on reconnect |
| `GET /api/runs/<run>/attempts/<attempt>` | Owned executor diagnostics and verified process output |
| `GET /api/runs/<run>/review/<task>` or `POST` | Exact Git review packet or review receipt |
| `GET /api/runs/<run>/gate` | Sealed Git integration evidence |
| `POST /api/runs/<run>/control/<action>` | Start, pause, resume, cancel, approve, or reject |

The journal remains authoritative. A browser disconnect closes its stream and leaves the detached coordinator running. Restart the server with the same database to reconnect. Scheduler events replay from SQLite. Git decisions and live executor diagnostics refresh periodically. Command output becomes visible when its attempt evidence is sealed.

The dashboard uses the existing scheduler and Codex CLI. ChatGPT sign-in stays configured on the host. Use `--local-only` to limit work launched through this dashboard. A durable `localOnly` scheduler policy applies across every entry point.
