# Attack Graph Modeler — Design Document

## Overview

A static single-page web application for modeling system security as an **attack graph**. Users create goals (nodes), connect them with attacks (edges), organize them into nested groups, and apply controls. The tool helps identify the lowest-cost attack paths so defenders know where to invest.

Deployed on GitHub Pages. All data stored locally in IndexedDB with JSON import/export.

---

## Domain Model

### Goal (Node)

A goal represents something an attacker wants to achieve.

| Field       | Type   | Description                                  |
|-------------|--------|----------------------------------------------|
| id          | string | UUID                                         |
| name        | string | Short label, e.g. "Code exec as www-data"    |
| description | string | Longer explanation                            |
| groupId     | string | ID of the group this goal belongs to (or null for ungrouped) |
| position    | {x, y} | Manual position on canvas (nullable — null means auto-layout) |

### Attack (Edge)

An attack is a directed edge from one goal to another — "if you have goal A, you can reach goal B via this attack."

| Field      | Type     | Description                                     |
|------------|----------|-------------------------------------------------|
| id         | string   | UUID                                            |
| name       | string   | Short label, e.g. "SQL injection"               |
| description| string   | Details of the attack                           |
| sourceId   | string   | Source goal ID                                  |
| targetId   | string   | Target goal ID                                  |
| likelihood | number   | 0.0–1.0, probability of success                |
| cost       | number   | Impact cost if exploited (arbitrary units)      |
| tags       | string[] | Tags like "local", "network", "physical"        |

**Derived field:** `risk = likelihood × cost`

### Group

Groups represent security boundaries (host, network segment, cloud account, etc.).

| Field       | Type     | Description                                   |
|-------------|----------|-----------------------------------------------|
| id          | string   | UUID                                          |
| name        | string   | e.g. "Production VPC"                         |
| description | string   | Boundary details                              |
| parentId    | string   | Parent group ID (null for top-level)          |
| tags        | string[] | e.g. ["network-segment", "local"]             |

**Nesting:** A group can have a parent group, forming a tree. A goal belongs to exactly one group. A goal implicitly belongs to all ancestor groups of its direct group.

### Control

A control is a defensive measure applied to a group that blocks attacks matching certain tags.

| Field            | Type     | Description                                 |
|------------------|----------|---------------------------------------------|
| id               | string   | UUID                                        |
| name             | string   | e.g. "Network firewall"                     |
| description      | string   | How the control works                       |
| groupId          | string   | Group this control is applied to            |
| affectedAttackTags | string[] | Attacks with any of these tags are blocked |

### Tag-Based Attack Restriction

Attacks carry tags. Groups carry tags. The restriction rule:

> An attack with tag T can only traverse between goals **within the same group that carries tag T** (or a descendant group of such a group). If the source and target goals are not in the same T-tagged group, the attack is **blocked by boundary**.

Example: An attack tagged `local` between two goals only works if both goals are in the same group tagged `local` (e.g., the same host).

### Control Blocking

> A control applied to a group blocks attacks whose tags **intersect** with the control's `affectedAttackTags`, for all attacks where **either endpoint** is in that group (or a descendant).

When an attack is blocked (by boundary or control), it is still shown in the graph but visually marked as mitigated, and excluded from path analysis.

---

## Path Analysis

**Algorithm:** Dijkstra's shortest path using `cost` as edge weight, considering only unblocked attacks.

**Use case:** Given a starting goal (attacker entry point) and a target goal, find the lowest-cost attack path. This reveals the weakest chain and where a new control would have the most impact.

**Output:**
- Ordered list of goals and attacks in the path
- Total path cost
- Highlighted path on the graph

Users can also run an "all paths from entry" analysis that colors the graph by reachability cost from a selected entry point.

---

## Architecture

```
attack-graph/
├── index.html              # Single HTML entry point
├── css/
│   └── main.css            # All styles
├── src/
│   ├── app.js              # Application entry, wires everything together
│   ├── db.js               # IndexedDB wrapper (CRUD for all entity types)
│   ├── model.js            # Domain types, validation, derived fields
│   ├── graph.js            # Cytoscape integration, rendering, layout
│   ├── analysis.js         # Path-finding algorithms
│   ├── ui/
│   │   ├── panels.js       # Side panel UI for editing entities
│   │   ├── toolbar.js      # Top toolbar (import/export, layout, analysis)
│   │   └── dialogs.js      # Modal dialogs (confirmations, forms)
│   └── io.js               # JSON import/export
├── test/
│   ├── model.test.js       # Domain logic tests
│   ├── analysis.test.js    # Path analysis tests
│   ├── db.test.js          # IndexedDB tests (using fake-indexeddb)
│   └── io.test.js          # Import/export round-trip tests
├── .github/
│   └── workflows/
│       └── ci.yml          # Type checking + tests
├── jsconfig.json           # TypeScript-powered JSDoc checking
├── package.json
└── docs/
    └── DESIGN.md           # This file
```

### Technology Choices

| Concern         | Choice                        | Rationale                              |
|-----------------|-------------------------------|----------------------------------------|
| Graph rendering | Cytoscape.js                  | Mature, supports compound nodes for groups, good layout algorithms |
| Storage         | IndexedDB via idb             | Lightweight promise wrapper, no build step needed |
| Testing         | bun:test                      | Fast, built-in with bun               |
| Type checking   | TypeScript in JSDoc mode      | No build step, types via comments      |
| Build           | None (vanilla ES modules)     | Static site, no bundler needed for GitHub Pages |
| Package manager | Bun                           | Fast, user-specified                   |
| CSS             | Vanilla CSS with custom properties | No framework overhead             |

### Module Responsibilities

- **db.js** — Thin IndexedDB layer. Opens database, provides `getAll`, `get`, `put`, `delete` for each entity store. No business logic.
- **model.js** — Pure functions: `createGoal()`, `createAttack()`, `computeRisk()`, `isAttackBlocked()`, `getAncestorGroups()`, validation.
- **graph.js** — Converts domain data to Cytoscape elements. Handles styling, compound nodes for groups, layout toggling, node drag persistence.
- **analysis.js** — Dijkstra implementation, path extraction, reachability coloring. Operates on domain data, not Cytoscape objects.
- **ui/panels.js** — Right-side panel that shows entity details and edit forms. Listens for Cytoscape selection events.
- **ui/toolbar.js** — Top bar with buttons: Add Goal, Add Attack, Add Group, Add Control, Import, Export, Auto-Layout, Analyze.
- **ui/dialogs.js** — Reusable modal for forms and confirmations.
- **io.js** — Serializes all entities to JSON, validates and imports JSON back, handles schema versioning.
- **app.js** — Boots the app: opens DB, loads data, initializes Cytoscape, wires event handlers between modules.

---

## Design System

### Philosophy

Sleek, dark, security-operations-center aesthetic. Clean lines, high contrast for readability, accent colors that evoke threat/defense status.

### Color Palette

```
--bg-primary:       #0a0e17     /* Deep navy-black, main background */
--bg-secondary:     #121a2b     /* Slightly lighter, panels/cards */
--bg-tertiary:      #1a2540     /* Hover states, active elements */
--bg-surface:       #1e2d4a     /* Raised surfaces, modals */

--text-primary:     #e2e8f0     /* Main text, high contrast */
--text-secondary:   #8899b4     /* Labels, descriptions */
--text-muted:       #4a5a78     /* Placeholders, disabled */

--accent-cyan:      #00d4ff     /* Primary accent — interactive elements, links */
--accent-cyan-dim:  #0088aa     /* Hover/pressed state for cyan */

--threat-red:       #ff3b5c     /* Attacks, unmitigated paths */
--threat-orange:    #ff8c42     /* Medium risk, warnings */
--threat-yellow:    #ffd166     /* Low risk indicators */

--control-green:    #00e676     /* Controls, mitigated states */
--control-green-dim:#00994d     /* Hover state for green */

--group-purple:     #7c4dff     /* Groups, boundaries */
--group-purple-dim: #5a35cc     /* Group hover */

--border:           #1e2d4a     /* Subtle borders */
--border-focus:     #00d4ff     /* Focused input borders */

--shadow:           0 4px 24px rgba(0, 0, 0, 0.5)
```

### Typography

```
--font-primary:     'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
--font-mono:        'JetBrains Mono', 'Fira Code', 'Consolas', monospace

--text-xs:          0.75rem     /* 12px — small labels */
--text-sm:          0.875rem    /* 14px — secondary text */
--text-base:        1rem        /* 16px — body text */
--text-lg:          1.25rem     /* 20px — section headings */
--text-xl:          1.5rem      /* 24px — panel titles */
--text-2xl:         2rem        /* 32px — page title (rare) */

--weight-normal:    400
--weight-medium:    500
--weight-semibold:  600
--weight-bold:      700
```

### Spacing & Radius

```
--space-xs:   4px
--space-sm:   8px
--space-md:   16px
--space-lg:   24px
--space-xl:   32px
--space-2xl:  48px

--radius-sm:  4px
--radius-md:  8px
--radius-lg:  12px
--radius-full: 9999px
```

### Component Patterns

**Buttons:**
- Primary: `--accent-cyan` background, `--bg-primary` text, `--radius-md`
- Danger: `--threat-red` background
- Ghost: transparent background, `--accent-cyan` text, subtle border on hover
- All buttons: `--font-primary`, `--weight-semibold`, `--text-sm`, 40px height

**Inputs:**
- `--bg-secondary` background, `--border` border, `--radius-md`
- Focus: `--border-focus` border with subtle glow (`0 0 0 2px rgba(0, 212, 255, 0.2)`)
- `--text-primary` text, `--text-muted` placeholder

**Cards/Panels:**
- `--bg-secondary` background, `--border` border, `--radius-lg`
- `--shadow` for elevated surfaces (modals, dropdowns)

**Tags/Badges:**
- Pill shape (`--radius-full`), `--text-xs`, `--weight-medium`
- Color-coded by context: attack tags in `--threat-red`, group tags in `--group-purple`, control tags in `--control-green`

### Graph Node Styles

| Element          | Shape       | Color             | Border            |
|------------------|-------------|-------------------|-------------------|
| Goal (default)   | Round rect  | `--bg-tertiary`   | `--accent-cyan`   |
| Goal (entry)     | Diamond     | `--bg-tertiary`   | `--threat-orange`  |
| Goal (target)    | Round rect  | `--bg-tertiary`   | `--threat-red`    |
| Group            | Compound    | `--bg-secondary` translucent | `--group-purple` dashed |
| Attack (active)  | Directed edge| —                | `--threat-red`    |
| Attack (blocked) | Directed edge| —                | `--text-muted` dashed |
| Path highlight   | —           | —                 | `--threat-yellow` glow |

---

## Data Flow

```
User Action → UI Event Handler → Model Validation → DB Write → Reload Cytoscape Elements → Re-render
```

1. User clicks "Add Goal" → toolbar dispatches event
2. Dialog opens with form → user fills in name, description, selects group
3. `model.createGoal()` validates and returns a goal object
4. `db.goals.put(goal)` writes to IndexedDB
5. `graph.reload()` reads all entities from DB, converts to Cytoscape elements, applies diff
6. Graph re-renders with new node

For edits: selection → panel populates → user edits → same flow from step 3.

---

## IndexedDB Schema

**Database name:** `attack-graph-db`
**Version:** 1

| Store      | Key Path | Indexes                |
|------------|----------|------------------------|
| goals      | id       | groupId                |
| attacks    | id       | sourceId, targetId     |
| groups     | id       | parentId               |
| controls   | id       | groupId                |
| metadata   | key      | —                      |

The `metadata` store holds app-level settings (e.g., last layout mode, canvas viewport position).

---

## JSON Export Format

```json
{
  "version": 1,
  "exportedAt": "2026-04-12T00:00:00.000Z",
  "goals": [...],
  "attacks": [...],
  "groups": [...],
  "controls": [...]
}
```

Import validates the schema version and all referential integrity (e.g., every goal's groupId must reference an existing group in the import, every attack's source/target must exist) before writing. Import replaces all data (after confirmation).

---

## UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│  ▸ Attack Graph Modeler            [toolbar buttons...]      │
├──────────────────────────────────────────┬───────────────────┤
│                                          │                   │
│                                          │   Detail Panel    │
│           Cytoscape Canvas               │                   │
│                                          │   (shows selected │
│                                          │    entity or      │
│                                          │    analysis       │
│                                          │    results)       │
│                                          │                   │
├──────────────────────────────────────────┴───────────────────┤
│  Status bar: entity counts, last save time                   │
└──────────────────────────────────────────────────────────────┘
```

- **Toolbar:** Add Goal, Add Group, Add Attack, Add Control | Auto-Layout toggle | Analyze | Import, Export
- **Canvas:** Main graph area, click to select, drag to move, right-click for context menu
- **Detail Panel:** Collapsible right panel. Shows properties of selected element with inline editing. Shows analysis results when running path analysis.
- **Status bar:** Quick stats — "12 goals, 8 attacks, 3 groups, 2 controls"

---

## Future Considerations (Out of Scope)

- Multi-user collaboration via network backend
- STRIDE/MITRE ATT&CK tag libraries
- Risk score aggregation and reporting
- Undo/redo
- Multiple graphs/projects
