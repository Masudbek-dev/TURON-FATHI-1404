# Province Architecture & Migration Plan — V10

## Preservation Principle
`Turon Fathi: 1404` V10 preserves the original V4 world map of **80 gameplay regions**, **161 unique border tuples**, **11 sea zones** (with `caspian` strictly landlocked via `dockSea`), and full save compatibility (`turon_fathi_1404_v4`, `v7`, `v7_1`, `v8`).

## Why Sub-Regions Are Rendered Separately From the 80-Region Graph
In the original V4 SVG world map, major empires such as the Timurid Empire (`timurid`), Ottoman Empire (`ottoman`), Golden Horde (`golden`), and Ming Dynasty (`ming`) are stored as single large outer polygons. In V9.1, straight-line Voronoi clipping created undesirable triangular subdivisions inside those empires.

## What V10 Changes
1. **Organic Curved Administrative Boundaries (NO Triangles)**:
   - Replaced Voronoi polygons with **25 hand-crafted Catmull-Rom curved river & mountain boundaries** (`src/data/internalProvinces.ts`): Amu Darya, Syr Darya, Zeravshan, Kopet Dag, Zagros, Hindu Kush, Yellow River, Yangtze, Volga, and Don corridors.
   - Inside the Timurid Empire, 15 historical provinces are demarcated: **Samarqand (Capital)**, **Bukhara**, **Khiva**, **Urganch**, **Tashkent**, **Andijan**, **Balkh**, **Herat**, **Merv**, **Tabriz**, **Baghdad**, **Isfahan**, **Shiraz**, **Kerman**, and **Kabul**.
2. **Capital City Correction**:
   - Timurid Empire's authoritative capital is strictly **Samarkand** (`[482, 224]`), anchored in `EMPIRE_CAPITALS`, `ProvinceState.capitalCity`, the 3D Gur-e-Amir/Registan citadel landmark, starting army placement, political overview, events, and EN/UZ localization — NOT Merv (`[426, 254]`).
3. **Zero Fake Save-Breaking Provinces**:
   - Internal sub-regions are clearly labeled as administrative districts within the parent empire (`timurid`, `ottoman`, `golden`, `ming`) rather than silently pretending to be independent 80-graph save keys.

## Future Full-Split Migration Path (V11 Optional)
If a future release splits `timurid` into 15 separately conquerable graph nodes:
1. Bump `SaveEnvelope.schemaVersion` from `'v8'` to `'v11'` while keeping `v4`/`v7`/`v7.1`/`v8` migration loaders.
2. Map legacy `timurid` ownership, treasury, and buildings proportionally to `tim_samarkand` (capital core) + sibling nodes (`tim_bukhara`, `tim_khiva`, `tim_urganch`, `tim_herat`, `tim_balkh`, `tim_tashkent`, `tim_andijan`, etc.).
3. Transfer docked fleets strictly by sea zone (`caspian` fleets stay on Khwarazm/Caspian ports; `red_gulf` fleets stay on Shiraz/Hormuz ports) to preserve the V7.1 `dockSea` fix.
4. Keep `timurid` as the empire faction tag owning all 15 child nodes until conquered individually.
