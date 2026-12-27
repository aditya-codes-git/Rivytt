# T2b · Offline Python and Go verification

Internal.18 adds two bounded Auto repair routes. Use a clean folder or checkout with one identifiable root test and one to four root source files. Choose Auto, describe a fix, check the recipient and file list, then approve. The provider gets approved source, paths and counts. Test bodies and logs stay local. Inspect Changes before creating a run. Applying remains a separate decision.

## Runtime contract

- Python 3.13 uses unittest with test_*.py. Supported dependencies are standard library and the reviewed pure Python six 1.17.0 wheel. The only accepted requirements.txt entry is `six==1.17.0 --hash=sha256:4721f391ed90541fddacab5acf947aa0d3dc7d27b2e1e8eda2be8970586c3274`. The first cache miss asks separately for that exact 11,050-byte PyPI artifact. No redirects, install hooks, native builds or pip. The temporary cache is checked on every use. Eviction may require fresh consent.
- Go 1.25 uses *_test.go and the standard library in one package. Module fetching, toolchain download, cgo and workspaces are disabled. A cold compile takes substantially longer than Node or Python. The compiler needs executable private scratch, two CPUs and a 768 MiB memory ceiling. Python uses noexec scratch, one CPU and 256 MiB.
- Both use Linux/amd64 Docker Desktop with no network, non-root uid, read-only root, no host mount, dropped capabilities, private IPC, bounded output and a fresh container for every check. Go compiles in tmpfs. Project code runs inside the container. This remains a shared-kernel boundary. Frozen inputs and test identities detect drift but cannot guarantee the integrity of hostile test harnesses.
- Reviewed images pulled by digest on this machine. For another machine obtain permission before downloading.

```powershell
docker pull python@sha256:2250ab58be81eeb3fc8bf1aed26c0cf3f3067a82646d2d769e032613e7432d7f
docker pull golang@sha256:c268a04d59aea0b180ed9946a658cfab9e7b3391dc90eed6e4969ccff98c851f
```

## Local evidence

- Electron with offline proposal peer, real Docker and two independent fixtures. Run test/t15-desktop.cjs --repair --python or --go. Each trigger found three failing cases, changed two files, passed all three twice, showed six tool receipts and displayed the diff. No owner changes. Captures under .desktop/t15-goal-mzYNdB and .desktop/t15-goal-LqP27z. Early Python capture assertion matched digits in a source hash. The corrected check uses word boundaries and private case names.
- node test/t2b-delivery.mjs python and go each exercised a separate disposable folder through frozen baseline, review, exact commit approval, private publication and explicit apply. An early restricted worker could not locate per-user Docker. Resolving the local install from the OS profile fixed it. Final logs are .desktop/t2b-python.log and .desktop/t2b-go.log.
- With RIVYTT_CHECK_DOCKER=1, 24 tests passed across isolated-check, t15, t2 and t2b. One further t15 test verified repeated network refusal under remembered sharing permission and subsequent explicit consent. Runtime absence and substitution used simulated inspect responses. Real containers exercised missing imports, zero tests, outbound connection denial and cancellation for each runtime. Local tests also covered invalid paths, changed checks, cache corruption, redirects, size, interrupted reservations and stale completion. See .desktop/t2b-reg.log.
- Both subscription-only Node pilots remain recorded in [T2a](t2-evidence.md). No new live model calls. These runtime demos qualify execution and delivery with deterministic proposals. They do not measure model quality on Python or Go.
- Typecheck and UI build passed. Candidate 0.11.0-internal.18-2695d1dc, manifest SHA-256 BF22D119C3063BFB7C33C56563BE720FC7DD058D2123246A1EA5219A2380D218. Existing shortcuts unchanged. Installed workbench and 125%, 150% and 200% scaling passed (.desktop/t2b-demo.log). The installed Node executable and packaged runtime-check.mjs also ran the delivered Python and Go fixtures. Three cases passed per language.

## Boundaries

This qualifies the bounded T2 routes only. General pip/Go module resolution, arbitrary package managers, nested packages, pytest, native extensions and multi-service environments remain outside these adapters. Existing Node and Vite preparation paths are unchanged. Unsupported inputs stop for review. The full desktop demos used source Electron. Installed checks are recorded separately.
