# Attack Graph Modeler

A static single-page web application for modeling system security as an **attack graph**. Create goals (nodes), connect them with attacks (edges), organize them into nested groups representing security boundaries, and apply controls. The tool identifies the lowest-cost attack paths so defenders know where to invest.

Deployed on GitHub Pages. All data stored locally in IndexedDB with JSON import/export.

## Domain Model

### Goal (Node)

Something an attacker wants to achieve (e.g. "Code exec as www-data"). Each goal belongs to a group and is positioned on the graph canvas.

### Attack (Edge)

A directed edge from one goal to another — "if you have goal A, you can reach goal B via this attack." Each attack carries a likelihood (0.0–1.0), cost, and tags. Risk is derived as `likelihood x cost`.

### Group

A security boundary such as a host, network segment, or cloud account. Groups can be nested to form a tree. Goals belong to exactly one group and implicitly inherit all ancestor groups.

### Control

A defensive measure applied to a group that blocks attacks matching certain tags. For example, a network firewall control on a VPC group blocks attacks tagged "network."

### Tag-Based Blocking

Attacks carry tags, and groups carry tags. An attack tagged `T` can only traverse between goals within the same `T`-tagged group (or its descendants). Controls further block attacks whose tags intersect with the control's affected tags.

Blocked attacks are still shown in the graph (dashed, dimmed) but excluded from path analysis.

## Path Analysis

Uses Dijkstra's shortest path on unblocked attacks (weighted by cost) to find the cheapest attack path between two goals. This reveals the weakest chain and where a new control would have the most impact.

## Architecture

```
attack-graph/
├── index.html              # Single HTML entry point
├── css/
│   └── main.css            # All styles
├── src/
│   ├── app.js              # Boot: opens DB, loads data, wires modules
│   ├── db.js               # IndexedDB wrapper (CRUD for all entities)
│   ├── model.js            # Domain types, validation, derived fields
│   ├── graph.js            # Cytoscape.js integration, rendering, layout
│   ├── analysis.js         # Dijkstra path-finding, reachability coloring
│   ├── io.js               # JSON import/export with schema validation
│   └── ui/
│       ├── panels.js       # Side panel for entity details and editing
│       ├── toolbar.js      # Top toolbar (add, layout, analyze, import/export)
│       ├── dialogs.js      # Modal dialogs (forms, confirmations)
│       └── contextmenu.js  # Right-click context menu
├── test/
│   ├── model.test.js       # Domain logic tests
│   ├── analysis.test.js    # Path analysis tests
│   ├── db.test.js          # IndexedDB tests (using fake-indexeddb)
│   └── io.test.js          # Import/export round-trip tests
├── docs/
│   └── DESIGN.md           # Full design document
└── .github/
    └── workflows/
        └── ci.yml          # Type checking + tests
```

### Technology Choices

| Concern         | Choice                        | Rationale                                      |
|-----------------|-------------------------------|------------------------------------------------|
| Graph rendering | Cytoscape.js                  | Mature, supports compound nodes for groups     |
| Storage         | IndexedDB via idb             | Lightweight promise wrapper, no build step      |
| Testing         | bun:test                      | Fast, built-in with Bun                        |
| Type checking   | TypeScript in JSDoc mode      | Types via comments, no build step              |
| Build           | None (vanilla ES modules)     | Static site, import maps for browser deps      |
| Package manager | Bun                           | Fast installs and test runner                  |
| CSS             | Vanilla CSS with custom props | No framework overhead                          |

## Design System

Dark, security-operations-center aesthetic with high contrast and accent colors that convey threat/defense status.

### Color Palette

| Role              | Color       | Usage                              |
|-------------------|-------------|------------------------------------|
| Background        | `#0a0e17`   | Main background                    |
| Accent cyan       | `#00d4ff`   | Interactive elements, links, focus |
| Threat red        | `#ff3b5c`   | Attacks, unmitigated paths         |
| Threat orange     | `#ff8c42`   | Medium risk, warnings              |
| Control green     | `#00e676`   | Controls, mitigated states         |
| Group purple      | `#7c4dff`   | Groups and boundaries (depth 0)    |
| Group teal        | `#00d4ff`   | Nested groups (depth 1)            |
| Group amber       | `#ffab00`   | Nested groups (depth 2)            |

Nested groups alternate colors by depth so they remain visually distinguishable.

### Graph Node Styles

| Element          | Shape        | Border Color   | Notes                  |
|------------------|--------------|----------------|------------------------|
| Goal (default)   | Round rect   | Cyan           |                        |
| Group            | Compound     | Dashed, varies | Color alternates by depth |
| Attack (active)  | Directed edge| Red            |                        |
| Attack (blocked) | Directed edge| Muted, dashed  | Excluded from analysis |
| Path highlight   | —            | Yellow glow    |                        |

## UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│  Attack Graph                          [toolbar buttons...]  │
├──────────────────────────────────────────┬───────────────────┤
│                                          │                   │
│                                          │   Detail Panel    │
│           Cytoscape Canvas               │                   │
│                                          │   (entity props,  │
│                                          │    editing,       │
│                                          │    analysis)      │
│                                          │                   │
├──────────────────────────────────────────┴───────────────────┤
│  Status bar: entity counts, last save time                   │
└──────────────────────────────────────────────────────────────┘
```

## Data Flow

```
User Action → UI Event → Model Validation → DB Write → Reload Graph → Re-render
```

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (latest)

### Install

```sh
bun install
```

### Run

Open `index.html` in a browser. No build step or dev server required — the app uses ES module import maps to load dependencies directly from a CDN.

### Test

```sh
bun test
```

### Type Check

```sh
bun run typecheck
```

### Export Format

Data can be exported as JSON and re-imported. The format includes a schema version and all entities with full referential integrity validation on import.

```json
{
  "version": 1,
  "exportedAt": "2026-04-12T00:00:00.000Z",
  "goals": [],
  "attacks": [],
  "groups": [],
  "controls": []
}
```
