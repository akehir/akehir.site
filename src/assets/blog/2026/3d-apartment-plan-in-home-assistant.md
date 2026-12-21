# 3D Apartment Plan in Home Assistant

_Published: 2026-12-21_
_Modified: 2026-12-21_

I've had the itch to get a proper 3D view of our apartment into Home Assistant for a while. There are a few floor plan cards out there, but the good interactive ones want admin access, HACS or model files uploaded to `/config/www` — and I didn't want to give my dashboard automation any of that. The plan should be displayed in the Plan dashboard, hosted, and stay within the permissions I already have.

The result runs in two flavors now: a static cutaway SVG embedded as a picture card, and the interactive [3D apartment plan demo](/assets/demos/apartment-3d/) that this page hosts — drag to rotate, scroll to zoom, click a room for its name, area and dimensions.

## From scan to geometry

The basis is a scan of the original floor plan. A Python generator keeps the whole apartment in plan coordinates (meters, one origin, +x east +y south): room bounds, wall segments with door and window gaps, balcony, furniture footprints. Every layout change is a coordinate edit, never a screen-space one. The renderer projects everything through a single `proj(x, y, z)` into an axonometric view, sorts every polygon by a depth key and emits flat SVG — no libraries, painter's algorithm, done.

Two things bit me when I turned the static picture into a real 3D scene:

- **Face culling.** The isometric renderer had hardcoded "draw the east and south faces". The moment you rotate the camera 90°, half the walls render inside-out. Fix: cull by the face normal transformed through the same rotation used in `proj` — for the T2 rotation a side face is visible iff `n.y - n.x > 0`.
- **Depth keys.** Rooms' floors were keyed by their center point, so a bed near the far corner sorted _under_ the floor polygon and vanished. Floors must key at their far corner; and the ground slab behind every floor, or it paints whole rooms over their furniture.

The same model exports to JSON, so the three.js version and the SVG can never drift apart — one source, both renders.

## No-admin 3D in Home Assistant

Here is the part I liked most. Home Assistant ships no Content-Security-Policy header, which means the Lovelace `resources` list happily `import()`s a `data:text/javascript;base64,...` module straight from the dashboard's storage config. That module registers a small custom card that renders the viewer in a sandboxed `srcdoc` iframe. No HACS, no hosted file, no admin token — the entire interactive 3D scene lives in the dashboard JSON itself.

And why host the scene here, then? Because it is a nicer artifact than a data URI buried in dashboard config. Note that this site's own nginx CSP (`script-src 'self'`) kills any CDN import on arrival, so `three.module.js` and `OrbitControls.js` are vendored right next to the page and the import map points at relative paths. Self-contained, offline-capable, strict-CSP-friendly.

Honest caveat: the room dimensions were reconstructed from the scan's tiny tables, not measured with a tape, and the furniture layout matches our living room as far as I can describe it. The balcony is in the right place now, though — after four corrections.
