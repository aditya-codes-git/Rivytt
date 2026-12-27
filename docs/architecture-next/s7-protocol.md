# S7 qualification protocol

Frozen before S4–S7 changes on acf8315. Windows x64, i5-13450HX, 24 GiB, Node 26.13.0, Electron 45.8.2, Docker Desktop Linux engine 29.9.2. Only disposable fixtures. No destructive host fault injection.

- Replay installed workbench and split once each. Exercise 100 toggles, three scales, 1k messages, 10k files, mixed queue, offline terminal, expired leases, cold cache and recovery fixtures. One failure blocks the associated claim. Allow 120 seconds per installed case, 300 for lead. Use existing per-test deadlines.
- Run 100 local samples per reported interactive p95, nearest rank. B1 visible acknowledgement under 100 ms and local stop within 250 ms. B2 usable text to paint under 100 ms. B3 useful discovery or cancellable progress within one second. B4 retains B1 under output. B5 recovery visible within one second after connection. Report maxima for smaller samples. Do not infer paint from broker times.
- Matched synthetic calendar pilot only. Four requests maximum per subscribed provider, two per route in opposite order. Stop on capacity, no retry. Existing adapter timeouts. No p95 or general latency claim. No destination beyond selected subscriptions and a separately authorized private disposable GitHub repository.
- Held-out beta needs independent projects and trials on a disposable host, matched cold and warm baselines, full disk and engine failure. Keep gates open for insufficient samples, absent trials, or unmatched baselines. No signed release.
