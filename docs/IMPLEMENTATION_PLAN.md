# Implementation Plan

Ordered phases. Each phase ends with a commit once docs and type checking pass.

---

## Phase 1: Project Scaffolding

- Initialize bun project with `package.json`
- Set up `jsconfig.json` for TypeScript-in-JSDoc checking
- Create `.github/workflows/ci.yml` with type-check + test steps
- Create `index.html` skeleton
- Create empty module files with JSDoc type definitions
- Create `css/main.css` with CSS custom properties from the design system
- Install dependencies: `cytoscape`, `idb`
- **Commit:** "Initial project scaffolding with design system and type definitions"

## Phase 2: Data Model & Database Layer

- Implement `src/model.js`:
  - Type definitions via JSDoc for Goal, Attack, Group, Control
  - Factory functions: `createGoal()`, `createAttack()`, `createGroup()`, `createControl()`
  - `computeRisk(attack)` — returns likelihood × cost
  - `isAttackBlockedByBoundary(attack, sourceGoal, targetGoal, groups)` — tag-based boundary check
  - `isAttackBlockedByControl(attack, controls, groups)` — control blocking check
  - `getAncestorGroups(groupId, groups)` — returns chain of parent groups
  - Validation functions for each entity type
- Implement `src/db.js`:
  - Open/upgrade IndexedDB with schema from design doc
  - CRUD operations for each store: `getAll`, `get`, `put`, `delete`
  - `clearAll()` for import replacement
  - `getMetadata(key)`, `setMetadata(key, value)`
- Write tests:
  - `test/model.test.js` — factory functions, risk computation, boundary blocking, control blocking, ancestor traversal
  - `test/db.test.js` — CRUD operations using `fake-indexeddb`
- **Commit:** "Implement data model and IndexedDB storage layer"

## Phase 3: Import/Export

- Implement `src/io.js`:
  - `exportGraph(db)` → JSON string with version, timestamp, all entities
  - `importGraph(jsonString, db)` → validates schema, checks referential integrity, replaces DB contents
  - Schema validation: version check, required fields, type checks
  - Referential integrity: all groupIds exist, all sourceId/targetId exist, no circular group nesting
- Write tests:
  - `test/io.test.js` — round-trip export→import, validation failures, integrity violations
- **Commit:** "Implement JSON import/export with validation"

## Phase 4: Path Analysis

- Implement `src/analysis.js`:
  - `findLowestCostPath(startId, targetId, goals, attacks, groups, controls)` — Dijkstra on unblocked attacks using cost as weight
  - `computeReachability(startId, goals, attacks, groups, controls)` — BFS/Dijkstra from entry point, returns cost-to-reach for all reachable goals
  - `getActiveAttacks(attacks, goals, groups, controls)` — filters to unblocked attacks only
- Write tests:
  - `test/analysis.test.js` — simple paths, blocked paths, unreachable goals, multiple paths preferring lowest cost
- **Commit:** "Implement Dijkstra path analysis and reachability"

## Phase 5: CSS & HTML Shell

- Build out `css/main.css`:
  - Full design system custom properties
  - Layout: toolbar, canvas area, detail panel, status bar
  - Component styles: buttons, inputs, modals, tags, cards
  - Responsive basics (panel collapse on narrow screens)
- Build out `index.html`:
  - Toolbar markup
  - Canvas container div
  - Detail panel structure
  - Status bar
  - Modal template
  - Load Google Fonts (Inter, JetBrains Mono)
- **Commit:** "Build HTML shell and CSS design system"

## Phase 6: Cytoscape Graph Integration

- Implement `src/graph.js`:
  - `initGraph(container)` — create Cytoscape instance with style config from design system
  - `loadElements(goals, attacks, groups)` — convert domain objects to Cytoscape elements (groups as compound/parent nodes)
  - `applyBlockedStyling(attacks, goals, groups, controls)` — mark blocked edges with dashed/muted style
  - `highlightPath(path)` — glow effect on path nodes/edges
  - `clearHighlights()` — remove path highlighting
  - `autoLayout()` — run layout algorithm (cola or dagre for hierarchy)
  - `savePositions(db)` — persist node positions to goal records
  - Handle node drag → update position in DB
  - Selection events → dispatch custom events for panel
- **Commit:** "Integrate Cytoscape with domain model rendering"

## Phase 7: UI — Toolbar & Dialogs

- Implement `src/ui/toolbar.js`:
  - Render toolbar buttons
  - Event handlers: add goal, add group, add attack, add control
  - Import/export button handlers (file picker for import, download for export)
  - Auto-layout toggle button
  - Analysis mode button
- Implement `src/ui/dialogs.js`:
  - Generic modal: `openDialog(title, fields, onSubmit)`
  - Field types: text, textarea, number, select, tag-input
  - Confirmation dialog: `confirm(message)`
  - Form validation feedback
- **Commit:** "Implement toolbar and dialog system"

## Phase 8: UI — Detail Panel & Editing

- Implement `src/ui/panels.js`:
  - Listen for graph selection events
  - Show selected entity properties
  - Inline edit mode with save/cancel
  - Delete button with confirmation
  - For attacks: show computed risk, blocked status
  - For groups: show child goals, applied controls
  - For analysis results: show path list with costs
- **Commit:** "Implement detail panel with entity editing"

## Phase 9: App Wiring & Integration

- Implement `src/app.js`:
  - Boot sequence: open DB → load all data → init graph → init UI
  - Wire cross-module events (toolbar → dialog → model → db → graph)
  - Status bar updates (entity counts, auto-save indicator)
  - Error handling (DB errors, import errors → toast notifications)
- Full integration test: manual testing of all flows
- **Commit:** "Wire application together, complete MVP"

## Phase 10: Polish & Deploy

- Add favicon (shield icon, inline SVG as data URI)
- Add loading state
- Keyboard shortcuts (Delete for selected element, Escape to deselect)
- Context menu on right-click (edit, delete, set as entry/target)
- Final visual polish pass
- Test GitHub Pages deployment config
- Update README with usage instructions
- **Commit:** "Polish, keyboard shortcuts, deployment ready"
