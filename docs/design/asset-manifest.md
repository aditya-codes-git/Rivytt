# Main UI asset manifest

Status: implemented in 0.3.0 using locally bundled Urbanist, the custom raster glass mark, original SVG interface symbols and dependency graphics, and CSS glass surfaces. React renderer dependencies are pinned in `package-lock.json`. No paid assets were purchased. Liquid Glass UI, React Bits, and 21st.dev components were researched but are not runtime dependencies.

| Asset | Selection / source | Placement | Delivery and gate |
|---|---|---|---|
| Typography | [Urbanist](https://github.com/coreyhu/Urbanist), OFL-1.1 | Navigation, conversation, controls | Bundle local font files and license; test weights, zoom and fallback |
| Rivytt brand mark | Original generated glass mark | Navigation and empty workspace | Raster bundled locally; final vector and replacement Windows shell icon are not claimed |
| Worker/state symbols | Original consistent vector family | Agents, plan rows, approvals | SVG symbols for agent, working, queued, passed, blocked, cancelled; labels convey state without color |
| Glass tabs | Original CSS; [Liquid Glass Tabs](https://liquidglass.onemorethink.dev/docs/tabs) researched | Inspector tabs | Custom implementation shipped without the WebGL kit |
| Glass controls | Original CSS; [Liquid Glass UI](https://liquidglass.onemorethink.dev/docs) researched | Project/account selectors and selected chrome controls | Local CSS surfaces; effects-off and software rendering exercised |
| Blue workspace backdrop | Custom gradient using ClassRescue-inspired palette | Outer chrome and navigation | CSS/static local texture; no perpetual shader needed |
| Empty-state illustrations | Original restrained vector scenes | New conversation, no changes, disconnected worker | Small cohesive set; keep primary instructions as real text |
| Inline dependency graphic | Custom data-driven SVG | Expandable plan message | Actual DAG edges and statuses; accessible text equivalent; no placeholder statistics |
| Optional subtle animation | [React Bits](https://www.reactbits.dev/get-started/introduction) | Empty-state accent or small transition only | MIT + Commons Clause, not plain MIT; review exact source/license and dependency cost before adopting |
| Optional community primitive | [21st.dev](https://21st.dev/community/components) | Candidate composer/command palette only | No selected component yet; review per-component terms, accessibility and dependencies; no paid purchase assumed |

Liquid Glass's documentation lists WebGL2 and a CSS fallback. Its documented setup lists React 19 and Tailwind v4. Rivytt 0.3.0 ships a React renderer with custom CSS; neither Tailwind nor this kit was required.

Every adopted external asset must record its upstream URL, exact version or commit, local file paths, license/notice files, modifications, and offline packaging behavior. React Bits is optional because its additional license conditions must fit the eventual distribution. Do not publish imported components as a standalone component library.

The intended result is one cohesive visual system. Avoid mixing unrelated card styles, adding decorative 3D blocks to the main conversation, distorting approval labels, or loading a full animation library for one small effect.

## External visual references

The [AI orchestrator visual reference](orchestrator-visual-reference.md) includes four unmodified Orchestrator.inc screenshots/illustrations under `assets/orchestrator-reference/`. Sources are pinned to upstream commit `498b61bcf1d9f660b3de1db08e2b0e3a34f11115`; attribution, file provenance and a copy of the repository's Apache-2.0 license accompany the reference. These documentation assets are available offline and are not runtime UI assets. No upstream components or branding were added to Rivytt's interface.

## Created concept assets

- [Approved Orchestrator-inspired workspace](assets/rivytt-orchestrator-approved.png): created with the built-in image generator using the official references and Rivytt's existing logo. Approved as a layout reference. Example task names, counts and results in the image are illustrative; the implementation derives its data from actual conversation and run records. This concept image is documentation only and is not bundled into the application UI.

- [Glass mark](assets/rivytt-glass-mark-concept.png): created with built-in imagegen, requested transparent background. Bundled as the interface raster mark. It is not a final vector or replacement Windows shell icon.
- [Conversation workspace reference](assets/conversation-workspace-reference.png): the second generated mockup, retained as the layout reference. Features in this image are proposed UI, not proof of implemented functionality.

Glass mark generation prompt:

> Create one premium original app brand asset for Rivytt, an agentic coding workspace. A single abstract folded ribbon suggesting the letter R through elegant geometry and negative space. Rounded sculpted edges, translucent cobalt blue and icy white glass, subtle lavender refraction, precise refined silhouette. Reference palette #1B339A #3560CF #8DB2F0. Designed to complement Urbanist typography and a blue/white conversation-first desktop app. Centered isolated emblem only, genuinely transparent background, square canvas, generous clear padding, no text, no letters printed on it, no wordmark, no mockup, no extra symbols, no surrounding interface. Strong recognizable silhouette, restrained highlights, minimal tiny details. This is a proposed material/brand asset, not a finished vector logo.
