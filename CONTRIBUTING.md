# Contributing to Rivytt

Rivytt targets Windows with Node.js 26.x. Read the [README](README.md) for supported workflows and the [documentation index](docs/README.md) for architecture and evidence.

## Set up

```powershell
npm ci
npm run desktop
```

Use disposable folders and synthetic accounts for development. Provider sign-in is needed when exercising a live integration. Keep credentials, account stores, private project files, and local execution data out of commits.

## Find the right area

- Desktop components and styles belong in `desktop/ui/src/`.
- Electron, workspace lifecycle, integration services, and packaging belong in `desktop/`.
- Scheduler, planning, Git, and core operations belong in `src/`.
- Tests and executable demos belong in `test/`. Reusable synthetic projects belong in `fixtures/`.
- User guides belong directly under `docs/`. Plans and phase evidence belong in `docs/architecture-next/`.
- Feasibility experiments live in `tools/feasibility/`; benchmarks and account probes live in `tools/benchmarks/`. Their generated evidence stays in the ignored root `.m0/` and `.m9/` directories.

`desktop/renderer/` is generated. Edit React source, run `npm run ui:build`, and include the corresponding generated assets when shipping the desktop app. Treat `dist/`, `.desktop/`, `.m*/`, and `node_modules/` as local output.

## Verify changes

1. Read the relevant acceptance criteria and preserve unrelated working-tree edits.
2. Reuse existing contracts and components. Keep the change focused.
3. Run `npm run typecheck` for core TypeScript and `npm run ui:build` for interface work.
4. Run tests exercising the changed behavior. Host changes also need `npm run test:host`. Run the full `npm test` suite when the scope justifies it.
5. Verify UI work in the installed app with both themes, keyboard navigation, enlarged layouts, reduced motion, and rapid toggles.

Docker-backed tests require their pinned Linux images. Live-provider benchmarks need a capped call budget. Record the provider, build, fixture, and limitations with the evidence.

## UI components

The desktop UI is an npm workspace. Its existing registry setup supports adding components from `desktop/ui`.

```powershell
cd desktop/ui
npx shadcn@latest add @prestige/<component>
```

Verify the individual component's license first. Use free components with redistribution rights and retained notices, or original components. Prestige Pro files are unsuitable for a public repository under their current license. The existing `@/components/prestigeui/shine-button` is a registry example. Preserve Rivytt's design, provider behavior, and accessibility requirements.

## Distribution

The repository has no project-wide license yet. Maintainers must choose one before inviting broad reuse. Keep third-party notices with their assets. Windows packages are currently unsigned. Public-release qualification is tracked separately from internal workflow evidence.
