import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APARTMENT_MODEL } from './apartment-model.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const demoDir = join(root, 'src/assets/demos/apartment-3d');
const entryDir = join(
  root,
  'src/app/pages/blog/entries/2026/3d-apartment-plan-in-home-assistant'
);
const DATA = JSON.stringify(APARTMENT_MODEL, null, 0);

mkdirSync(join(demoDir, 'vendor/jsm/controls'), { recursive: true });
mkdirSync(entryDir, { recursive: true });

const threePkg = join(root, 'node_modules/three/package.json');
copyFileSync(
  join(root, 'node_modules/three/build/three.module.js'),
  join(demoDir, 'vendor/three.module.js')
);
copyFileSync(
  join(root, 'node_modules/three/examples/jsm/controls/OrbitControls.js'),
  join(demoDir, 'vendor/jsm/controls/OrbitControls.js')
);

writeFileSync(join(demoDir, 'scene.json'), DATA);
writeFileSync(
  join(entryDir, 'apartment-scene.data.ts'),
  'export const APARTMENT_SCENE = ' + DATA + ';\n'
);

const viewerScript = (dataInline, importmap) => `
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const S = ${dataInline};
const WH = S.wh;
const box3 = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
box3.appendChild(renderer.domElement);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
camera.position.set(-6.5, 12.5, 15.5);
const ctl = new OrbitControls(camera, renderer.domElement);
ctl.target.set(S.W / 2, 0.6, S.D / 2);
ctl.enableDamping = true;
ctl.maxPolarAngle = Math.PI * 0.49;
ctl.minDistance = 4;
ctl.maxDistance = 45;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f46, 1.05));
const dl = new THREE.DirectionalLight(0xfff4e0, 1.6);
dl.position.set(-8, 14, 6);
scene.add(dl);
const dl2 = new THREE.DirectionalLight(0xbcd0ff, 0.5);
dl2.position.set(10, 8, -6);
scene.add(dl2);
const roomMeshes = [];
function addBox(o, opt = {}) {
  const w = o.x1 - o.x0, d = o.y1 - o.y0, h = o.h;
  if (w <= 0.001 || d <= 0.001 || h <= 0.001) return;
  const top = new THREE.Color(o.top), side = new THREE.Color(o.side || o.top);
  const mats = [side, side, top, new THREE.Color(0x121316), side, side].map((c) =>
    new THREE.MeshLambertMaterial({ color: c, transparent: opt.alpha !== undefined, opacity: opt.alpha ?? 1 })
  );
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  m.position.set(o.x0 + w / 2, (o.base || 0) + h / 2, o.y0 + d / 2);
  scene.add(m);
  if (opt.room) {
    m.userData.room = opt.room;
    roomMeshes.push(m);
  }
  return m;
}
for (const f of S.floors) {
  const r = S.rooms.find((r) => r.x0 === f.x0 && r.y0 === f.y0 && r.x1 === f.x1 && r.y1 === f.y1);
  const m = addBox({ ...f, h: 0.05, base: 0.1 }, r ? { room: r } : {});
  if (r) r.floorMesh = m;
}
for (const o of S.objects) addBox({ ...o, base: o.h <= 0.11 ? 0 : 0.15 });
const L = S.loggia;
addBox({ x0: L[0], y0: L[1] + 0.06, x1: L[0] + 0.05, y1: L[3] - 0.06, h: 0.55, base: 0.55, top: '#7fa8c8', side: '#7fa8c8' }, { alpha: 0.35 });
function sprite(r) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 160;
  const g = cv.getContext('2d');
  g.font = '600 56px Inter,Segoe UI,Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(12,14,17,.85)';
  g.strokeText(r.name, 256, 52);
  g.fillStyle = '#edeae2';
  g.fillText(r.name, 256, 52);
  g.font = '400 38px Inter,Segoe UI,Arial';
  g.strokeText(r.area.toFixed(1) + ' m\\u00b2', 256, 116);
  g.fillStyle = '#b3ab9d';
  g.fillText(r.area.toFixed(1) + ' m\\u00b2', 256, 116);
  const t = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  const sc = Math.min(2.6, 1.35 + r.area / 14);
  sp.scale.set(sc, (sc * 160) / 512, 1);
  sp.position.set((r.x0 + r.x1) / 2, WH + 1.15, (r.y0 + r.y1) / 2);
  scene.add(sp);
}
S.rooms.forEach(sprite);
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const tip = document.getElementById('tip');
let down = null, prevHi = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const b = renderer.domElement.getBoundingClientRect();
  mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -(((e.clientY - b.top) / b.height) * 2 - 1));
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(roomMeshes)[0];
  if (prevHi) {
    prevHi.material[2].color.copy(prevHi.userData.baseTop);
    prevHi = null;
  }
  if (hit) {
    const r = hit.object.userData.room;
    // r comes from the statically generated scene data, no untrusted input
    tip.innerHTML =
      r.name + '<small>' + r.area.toFixed(1) + ' m\\u00b2 &middot; ' + (r.x1 - r.x0).toFixed(2) + ' \\u00d7 ' + (r.y1 - r.y0).toFixed(2) + ' m</small>';
    tip.style.opacity = 1;
    const fm = r.floorMesh;
    fm.userData.baseTop = fm.material[2].color.clone();
    fm.material[2].color.multiplyScalar(1.45);
    prevHi = fm;
  } else tip.style.opacity = 0;
});
function resize() {
  const w = box3.clientWidth, h = box3.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(box3);
resize();
(function loop() {
  requestAnimationFrame(loop);
  ctl.update();
  renderer.render(scene, camera);
})();
`;

const html = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>3D Apartment Plan — Drusbergstrasse 14</title>
    <meta name="description" content="Interactive 3D model of our apartment floor plan built with three.js. Built for embedding in Home Assistant." />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <style>
      html,
      body {
        margin: 0;
        height: 100%;
        overflow: hidden;
        background: #16181d;
        font-family: Inter, Segoe UI, Helvetica, Arial, sans-serif;
      }
      #c {
        width: 100%;
        height: 100%;
        display: block;
      }
      #tip {
        position: fixed;
        left: 14px;
        bottom: 14px;
        padding: 8px 14px;
        background: rgba(22, 24, 28, 0.92);
        border: 1px solid #3a4048;
        border-radius: 8px;
        color: #ece9e1;
        font-size: 14px;
        font-weight: 600;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.15s;
      }
      #tip small {
        display: block;
        font-weight: 400;
        color: #a9a296;
      }
      #hint {
        position: fixed;
        right: 14px;
        bottom: 14px;
        color: #6d675e;
        font-size: 12px;
        pointer-events: none;
      }
    </style>
    <script type="importmap">
      { "imports": { "three": "./vendor/three.module.js", "three/addons/": "./vendor/jsm/" } }
    </script>
  </head>
  <body>
    <a id="back" href="/blog/3d-apartment-plan-in-home-assistant" style="position:fixed;top:12px;left:14px;z-index:2;color:#9aa0a8;font-size:13px;text-decoration:none">← akehir.com/blog</a>
    <div id="c"></div>
    <div id="tip"></div>
    <div id="hint">drag to rotate · scroll to zoom · click a room</div>
    <script type="module">${viewerScript(DATA, 'importmap')}</script>
  </body>
</html>
`;
writeFileSync(join(demoDir, 'index.html'), html);

console.log(
  'apartment demo generated: vendor/three, scene.json (%d bytes), index.html, apartment-scene.data.ts',
  DATA.length
);
