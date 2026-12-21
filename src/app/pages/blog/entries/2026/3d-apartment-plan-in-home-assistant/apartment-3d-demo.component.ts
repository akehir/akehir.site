import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { inject } from '@angular/core';
import { APARTMENT_SCENE } from './apartment-scene.data';

interface RoomBox {
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  area: number;
  floorMesh?: THREE.Mesh;
}
interface GeomBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
  top: string;
  side?: string;
  base?: number;
}
interface SceneModel {
  W: number;
  D: number;
  wh: number;
  rooms: RoomBox[];
  loggia: number[];
  objects: GeomBox[];
  floors: GeomBox[];
}

@Component({
  selector: 'ake-apartment-3d-demo',
  template: `
    <div class="apt3d-wrap">
      <div #box class="apt3d-box"></div>
      <div #tip class="apt3d-tip"></div>
      <div class="apt3d-hint">
        drag to rotate &middot; scroll to zoom &middot; click a room
      </div>
    </div>
  `,
  styles: [
    `
      .apt3d-wrap {
        position: relative;
        width: 100%;
        margin: 24px 0;
      }
      .apt3d-box {
        width: 100%;
        height: min(70vh, 680px);
        background: #16181d;
        border-radius: 10px;
        overflow: hidden;
      }
      .apt3d-box canvas {
        display: block;
      }
      .apt3d-tip {
        position: absolute;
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
      .apt3d-tip small {
        display: block;
        font-weight: 400;
        color: #a9a296;
      }
      .apt3d-hint {
        position: absolute;
        right: 14px;
        bottom: 14px;
        color: #6d675e;
        font-size: 12px;
        pointer-events: none;
      }
    `,
  ],
})
export class Apartment3dDemoComponent implements AfterViewInit, OnDestroy {
  @ViewChild('box') boxRef!: ElementRef<HTMLDivElement>;
  @ViewChild('tip') tipRef!: ElementRef<HTMLDivElement>;
  private renderer?: THREE.WebGLRenderer;
  private controls?: OrbitControls;
  private raf = 0;
  private ro?: ResizeObserver;

  private readonly zone = inject(NgZone);

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => this.init());
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.controls?.dispose();
    this.renderer?.dispose();
  }

  private init(): void {
    const S = APARTMENT_SCENE as unknown as SceneModel;
    const box3 = this.boxRef.nativeElement;
    const tip = this.tipRef.nativeElement;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer = renderer;
    box3.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    camera.position.set(-6.5, 12.5, 15.5);
    const ctl = new OrbitControls(camera, renderer.domElement);
    this.controls = ctl;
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

    const roomMeshes: THREE.Mesh[] = [];
    const addBox = (
      o: GeomBox,
      opt: { room?: RoomBox; alpha?: number } = {}
    ): THREE.Mesh | undefined => {
      const w = o.x1 - o.x0;
      const d = o.y1 - o.y0;
      const h = o.h;
      if (w <= 0.001 || d <= 0.001 || h <= 0.001) return undefined;
      const top = new THREE.Color(o.top);
      const side = new THREE.Color(o.side || o.top);
      const mats = [side, side, top, new THREE.Color(0x121316), side, side].map(
        c =>
          new THREE.MeshLambertMaterial({
            color: c,
            transparent: opt.alpha !== undefined,
            opacity: opt.alpha ?? 1,
          })
      );
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
      m.position.set(o.x0 + w / 2, (o.base || 0) + h / 2, o.y0 + d / 2);
      scene.add(m);
      if (opt.room) {
        m.userData['room'] = opt.room;
        roomMeshes.push(m);
      }
      return m;
    };

    for (const f of S.floors) {
      const r = S.rooms.find(
        r => r.x0 === f.x0 && r.y0 === f.y0 && r.x1 === f.x1 && r.y1 === f.y1
      );
      const m = addBox({ ...f, h: 0.05, base: 0.1 }, r ? { room: r } : {});
      if (r) r.floorMesh = m;
    }
    for (const o of S.objects) addBox({ ...o, base: o.h <= 0.11 ? 0 : 0.15 });
    const L = S.loggia;
    addBox(
      {
        x0: L[0],
        y0: L[1] + 0.06,
        x1: L[0] + 0.05,
        y1: L[3] - 0.06,
        h: 0.55,
        base: 0.55,
        top: '#7fa8c8',
        side: '#7fa8c8',
      },
      { alpha: 0.35 }
    );

    for (const r of S.rooms) {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 160;
      const g = cv.getContext('2d')!;
      g.font = '600 56px Inter,Segoe UI,Arial';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 10;
      g.strokeStyle = 'rgba(12,14,17,.85)';
      g.strokeText(r.name, 256, 52);
      g.fillStyle = '#edeae2';
      g.fillText(r.name, 256, 52);
      g.font = '400 38px Inter,Segoe UI,Arial';
      g.strokeText(r.area.toFixed(1) + ' m²', 256, 116);
      g.fillStyle = '#b3ab9d';
      g.fillText(r.area.toFixed(1) + ' m²', 256, 116);
      const tex = new THREE.CanvasTexture(cv);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          depthTest: false,
          transparent: true,
        })
      );
      const sc = Math.min(2.6, 1.35 + r.area / 14);
      sp.scale.set(sc, (sc * 160) / 512, 1);
      sp.position.set((r.x0 + r.x1) / 2, S.wh + 1.15, (r.y0 + r.y1) / 2);
      scene.add(sp);
    }

    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let down: number[] | null = null;
    let prevHi: THREE.Mesh | null = null;
    renderer.domElement.addEventListener(
      'pointerdown',
      e => (down = [e.clientX, e.clientY])
    );
    renderer.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)
        return;
      const b = renderer.domElement.getBoundingClientRect();
      mouse.set(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        -(((e.clientY - b.top) / b.height) * 2 - 1)
      );
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(roomMeshes)[0];
      if (prevHi) {
        (prevHi.material as THREE.MeshLambertMaterial[])[2].color.copy(
          prevHi.userData['baseTop'] as THREE.Color
        );
        prevHi = null;
      }
      if (hit) {
        const r = hit.object.userData['room'] as RoomBox;
        // r comes from the statically generated scene data, no untrusted input
        tip.innerHTML =
          r.name +
          '<small>' +
          r.area.toFixed(1) +
          ' m² &middot; ' +
          (r.x1 - r.x0).toFixed(2) +
          ' × ' +
          (r.y1 - r.y0).toFixed(2) +
          ' m</small>';
        tip.style.opacity = '1';
        const fm = r.floorMesh!;
        fm.userData['baseTop'] = (
          fm.material as THREE.MeshLambertMaterial[]
        )[2].color.clone();
        (fm.material as THREE.MeshLambertMaterial[])[2].color.multiplyScalar(
          1.45
        );
        prevHi = fm;
      } else {
        tip.style.opacity = '0';
      }
    });

    const resize = () => {
      const w = box3.clientWidth;
      const h = box3.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    this.ro = new ResizeObserver(resize);
    this.ro.observe(box3);
    resize();

    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      ctl.update();
      renderer.render(scene, camera);
    };
    loop();
  }
}
