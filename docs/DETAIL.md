# Model Selector

Two-level model picker: choose an API provider, then choose a model within it.

Replaces the harness built-in flat model selection window with a hierarchical, search-first provider → model picker wired through the same shared catalog and selection RPC as the host implementation.

## Behavior

1. Open the composer model seat or run `/provider`.
2. Two-column cascade: the left column lists the picked provider's models (with search when it has more than four); the right column lists API providers with model counts.
3. Click a provider to switch the left column to its models; the mouse only moves between columns — no back navigation.
4. The right column bottom pins session settings: reasoning effort and the plugins' extra options (agent-team toggle and friends).
5. Select a model to submit via the shared `session.selectModel` flow; `/model` (flat, grouped) stays available over the same state.

## Compatibility

The host-generation model catalog is read through `remote.models.catalog()` on DSH 0.2.3 and newer, with `remote.session.modelCatalog()` kept as the fallback for 0.2.2. The composer seat, its `conversation.input.model.label` / `.options` children and the `/model`, `/provider` popupSelect entries register against the same slot and command contracts as the shipped model-selection plugin. A registration failure shows a red corner badge (`MS-*`) instead of tearing the plugin down.

## Files

| File | Role |
| --- | --- |
| `index.js` | Host half — bundle lifecycle entry. |
| `client.js` | Client half — slots, commands, catalog + selection logic. |
| `cordis.patch.yml` | Bundle install patch. |
| `locale/en.json` / `locale/zh.json` | User-facing copy. |
| `icon.svg` | Plugin icon. |
| `docs/DETAIL.md` | This document. |
