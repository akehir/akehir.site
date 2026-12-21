## From Scan to Geometry

The basis is a scan of the original floor plan. A generator keeps the whole apartment in plan coordinates (meters, one origin, +x east +y south): room bounds, wall segments with door and window gaps, balcony, furniture footprints. Every layout change is a coordinate edit, never a screen-space one. The renderer projects everything through a single `proj(x, y, z)` into an axonometric view, sorts every polygon by a depth key and emits flat SVG — no libraries, painter's algorithm, done. The same model exports to JSON and drives the interactive scene above, so the static picture card in my dashboard and the 3D viewer can never drift apart.

Two things bit me when I turned the static picture into a real 3D scene:

- **Face culling.** The isometric renderer had hardcoded "draw the east and south faces". The moment you rotate the camera 90°, half the walls render inside-out. Fix: cull by the face normal transformed through the same rotation used in `proj` — for a 90° turn a side face is visible iff `n.y - n.x > 0`.
- **Depth keys.** Rooms' floors were keyed by their center point, so a bed near the far corner sorted _under_ the floor polygon and vanished. Floors must key at their far corner; and the ground slab behind every floor, or it paints whole rooms over their furniture.

## No-Admin 3D in Home Assistant

Here is the part I liked most. Home Assistant ships no Content-Security-Policy header, which means the Lovelace `resources` list happily `import()`s a `data:text/javascript;base64,...` module straight from the dashboard's storage config. That module registers a small custom card that renders the viewer in a sandboxed `srcdoc` iframe. No HACS, no hosted file, no admin token — the entire interactive 3D scene lives in the dashboard JSON itself.

The scene generation on this site is deliberately build-time only: `npm run build` runs `npm run generate:apartment-demo`, which copies `three.module.js` and `OrbitControls.js` out of `node_modules` into the demo assets, emits `scene.json`, and generates the typed scene module the Angular component above imports. The repository contains only my own code and the model — never the library, never generated output.

And that strict CSP is also why the library has to be vendored per-page: this site's nginx answers with `script-src 'self'`, so any CDN import would be dead on arrival. The import map in the Home Assistant page therefore points at relative paths next to the page — self-contained, offline-capable, strict-CSP-friendly.

The Home Assistant page at `/assets/demos/apartment-3d/` exists for exactly one purpose: to be embedded in Home Assistant. The demo above is the same renderer, but as a proper Angular component in this bundle.
