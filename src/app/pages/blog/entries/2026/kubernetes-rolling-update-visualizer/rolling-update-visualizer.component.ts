import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

type Generation = 1 | 2;
type PodPhase = 'Running' | 'Terminating';

interface Pod {
  id: number;
  name: string;
  gen: Generation;
  phase: PodPhase;
  ready: boolean;
  readySince: number | null;
  startupDone: boolean;
  bornAt: number;
  containerStartedAt: number | null;
  crashUntil: number | null;
  nextStartupAt: number | null;
  nextLiveAt: number | null;
  lastStartupAt: number | null;
  lastStartupOk: boolean;
  lastLiveAt: number | null;
  lastLiveOk: boolean;
  startupFails: number;
  liveFails: number;
  restarts: number;
  terminatingAt: number | null;
  requests: number;
  lastTrafficAt: number | null;
}

interface SimConfig {
  replicas: number;
  maxSurge: number;
  maxUnavailable: number;
  minReadySeconds: number;
  terminationGrace: number;
  podStartupTime: number;
  failureRate: number;
  startupFailureThreshold: number;
  startupPeriod: number;
  startupDelay: number;
  livenessFailureThreshold: number;
  livenessPeriod: number;
  livenessDelay: number;
  speed: number;
}

type NumKey = Exclude<keyof SimConfig, 'speed'>;

interface SimEvent {
  id: number;
  at: string;
  msg: string;
  color: string;
}

const GEN_HASH: Record<Generation, string> = { 1: '7d4f9', 2: 'b8c2e' };
const TICK_MS = 100;
const TICK_S = 0.1;
const BACKOFF = 3;
const CREATE_DELAY = 0.6;
const TRAFFIC_INTERVAL = 0.35;
const FLASH_WINDOW = 0.7;
const DELETE_COOLDOWN = 0.4;

const COLOR_OLD = '#115e59';
const COLOR_NEW = '#6d5500';
const COLOR_CRASH = '#7e2020';
const COLOR_TERM = '#3f3f3f';
const COLOR_OK = '#00ff41';
const COLOR_OK_DIM = '#1d7a34';
const COLOR_FAIL = '#ff3b3b';
const COLOR_FAIL_DIM = '#8f1d1d';
const COLOR_NONE = '#1a1a1a';

@Component({
  selector: 'ake-rolling-update-visualizer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [],
  template: `
    <div class="kru">
      <div class="kru-titlebar">
        <span class="kru-title">Rolling Update Visualizer</span>
        <span class="kru-subtitle"
          >deployment/akehir-site · namespace/default</span
        >
      </div>

      <div class="kru-statusgrid">
        @for (cell of statusCells(); track cell.label) {
          <div class="kru-statuscell">
            <div class="kru-label">{{ cell.label }}</div>
            <div class="kru-statusval" [style.color]="cell.color">
              {{ cell.value }}
            </div>
          </div>
        }
      </div>

      <div class="kru-banner" [class.kru-blink]="deploying()">
        {{
          deploying()
            ? '⟳ Rolling Update in progress'
            : '✓ Stable — all replicas available'
        }}
      </div>

      <div class="kru-trafficbar">
        <span class="kru-label">external traffic → svc/akehir-site:80</span>
        <span class="kru-dot" [style.background-color]="trafficColor()"></span>
        <span class="kru-strong">{{ requests }} req</span>
        <span
          class="kru-strong kru-right"
          [style.color]="backends() ? COLOR_OK : COLOR_FAIL">
          {{ backends() }} ready endpoint{{ backends() === 1 ? '' : 's' }}
        </span>
      </div>

      <div class="kru-controls">
        <div class="kru-group">
          <div class="kru-heading">Deployment</div>
          <div class="kru-fields">
            <label class="kru-field">
              <span>replicas</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="12"
                [value]="cfg().replicas"
                (input)="setNum('replicas', $event)" />
            </label>
            <label class="kru-field">
              <span>maxSurge</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="6"
                [value]="cfg().maxSurge"
                (input)="setNum('maxSurge', $event)" />
            </label>
            <label class="kru-field">
              <span>maxUnavail.</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="6"
                [value]="cfg().maxUnavailable"
                (input)="setNum('maxUnavailable', $event)" />
            </label>
            <label class="kru-field">
              <span>minReady (s)</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="600"
                [value]="cfg().minReadySeconds"
                (input)="setNum('minReadySeconds', $event)" />
            </label>
            <label class="kru-field">
              <span>gracePeriod (s)</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="300"
                [value]="cfg().terminationGrace"
                (input)="setNum('terminationGrace', $event)" />
            </label>
          </div>
          <div class="kru-hint">
            minReady only gates rollout progress (availableReplicas) — the
            service routes to ready pods immediately
          </div>
          @if (cfg().maxSurge === 0 && cfg().maxUnavailable === 0) {
            <div class="kru-warn">
              ! maxSurge and maxUnavailable cannot both be 0
            </div>
          }
        </div>

        <div class="kru-group">
          <div class="kru-heading">Container</div>
          <div class="kru-fields">
            <label class="kru-field">
              <span>startup (s)</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="60"
                [value]="cfg().podStartupTime"
                (input)="setNum('podStartupTime', $event)" />
            </label>
            <label class="kru-field">
              <span>fail rate %</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="100"
                [value]="cfg().failureRate"
                (input)="setNum('failureRate', $event)" />
            </label>
            <label class="kru-field">
              <span>speed</span>
              <select class="kru-select" (change)="setSpeed($event)">
                <option [value]="0.5" [selected]="cfg().speed === 0.5">
                  0.5×
                </option>
                <option [value]="1" [selected]="cfg().speed === 1">
                  1× real
                </option>
                <option [value]="2" [selected]="cfg().speed === 2">2×</option>
                <option [value]="5" [selected]="cfg().speed === 5">5×</option>
                <option [value]="10" [selected]="cfg().speed === 10">
                  10×
                </option>
              </select>
            </label>
          </div>
          <div class="kru-hint">
            fail rate % makes probe calls randomly answer red (flaky container)
          </div>
        </div>

        <div class="kru-group">
          <div class="kru-heading">startupProbe · GET /healthz:8080</div>
          <div class="kru-fields">
            <label class="kru-field">
              <span>failureThreshold</span>
              <input
                class="kru-input"
                type="number"
                min="1"
                max="9"
                [value]="cfg().startupFailureThreshold"
                (input)="setNum('startupFailureThreshold', $event)" />
            </label>
            <label class="kru-field">
              <span>periodSeconds</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="60"
                [value]="cfg().startupPeriod"
                (input)="setNum('startupPeriod', $event)" />
            </label>
            <label class="kru-field">
              <span>initialDelay</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="60"
                [value]="cfg().startupDelay"
                (input)="setNum('startupDelay', $event)" />
            </label>
          </div>
        </div>

        <div class="kru-group">
          <div class="kru-heading">livenessProbe · GET /livez:8080</div>
          <div class="kru-fields">
            <label class="kru-field">
              <span>failureThreshold</span>
              <input
                class="kru-input"
                type="number"
                min="1"
                max="9"
                [value]="cfg().livenessFailureThreshold"
                (input)="setNum('livenessFailureThreshold', $event)" />
            </label>
            <label class="kru-field">
              <span>periodSeconds</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="60"
                [value]="cfg().livenessPeriod"
                (input)="setNum('livenessPeriod', $event)" />
            </label>
            <label class="kru-field">
              <span>initialDelay</span>
              <input
                class="kru-input"
                type="number"
                min="0"
                max="60"
                [value]="cfg().livenessDelay"
                (input)="setNum('livenessDelay', $event)" />
            </label>
          </div>
        </div>
      </div>

      <div class="kru-actions">
        <button type="button" (click)="deploy()" class="kru-deploy">
          ▶ kubectl apply (v{{ revision() }})
        </button>
        <button type="button" (click)="reset()" class="kru-reset">reset</button>
        <span class="kru-label">trigger a rollout of the new replicaSet</span>
      </div>

      <div class="kru-pods">
        <div class="kru-legend">
          <span class="kru-legend-item">
            <span class="kru-swatch" [style.background-color]="COLOR_OLD"></span
            >old replicaSet
          </span>
          <span class="kru-legend-item">
            <span class="kru-swatch" [style.background-color]="COLOR_NEW"></span
            >new replicaSet
          </span>
          <span class="kru-legend-item">
            <span
              class="kru-swatch"
              [style.background-color]="COLOR_CRASH"></span
            >crashing / backoff
          </span>
          <span class="kru-legend-item">
            <span
              class="kru-swatch"
              [style.background-color]="COLOR_TERM"></span
            >terminating
          </span>
        </div>
        <div class="kru-podgrid">
          @for (pod of pods(); track pod.id) {
            <div class="kru-pod" [style.background-color]="podColor(pod)">
              <div class="kru-podhead">
                <span class="kru-podname">{{ pod.name }}</span>
                <span class="kru-podgen">v{{ revOf(pod.gen) }}</span>
              </div>
              <div class="kru-podrow">
                <span>{{ podStatus(pod) }}</span>
                <span>{{ podReadyText(pod) }}</span>
              </div>
              <div class="kru-bar">
                <div class="kru-barfill" [style.width.%]="progress(pod)"></div>
              </div>
              <div class="kru-probegrid">
                <div class="kru-probe">
                  <div>startup</div>
                  <div
                    class="kru-probecell"
                    [style.background-color]="
                      probeColor(pod.lastStartupAt, pod.lastStartupOk)
                    "></div>
                  <div>
                    {{ pod.startupFails }}/{{ cfg().startupFailureThreshold }}
                    fail
                  </div>
                </div>
                <div class="kru-probe">
                  <div>liveness</div>
                  <div
                    class="kru-probecell"
                    [style.background-color]="
                      probeColor(pod.lastLiveAt, pod.lastLiveOk)
                    "></div>
                  <div>
                    {{ pod.liveFails }}/{{ cfg().livenessFailureThreshold }}
                    fail
                  </div>
                </div>
                <div class="kru-probe">
                  <div>GET /</div>
                  <div
                    class="kru-probecell"
                    [style.background-color]="trafficCellColor(pod)"></div>
                  <div>{{ pod.requests }} req</div>
                </div>
              </div>
              <div class="kru-podrest">restarts: {{ pod.restarts }}</div>
            </div>
          } @empty {
            <div class="kru-empty">
              no pods — scale up replicas or hit deploy
            </div>
          }
        </div>
      </div>

      <div class="kru-footgrid">
        <div class="kru-footpanel">
          <div class="kru-heading">kubectl get events</div>
          <ul class="kru-eventlist">
            @for (ev of events(); track ev.id) {
              <li class="kru-event">
                <span class="kru-eventat">{{ ev.at }}</span>
                <span [style.color]="ev.color">{{ ev.msg }}</span>
              </li>
            } @empty {
              <li class="kru-muted">No events.</li>
            }
          </ul>
        </div>
        <div class="kru-footpanel">
          <div class="kru-heading">deployment.yaml</div>
          <pre class="kru-pre">{{ manifest() }}</pre>
        </div>
      </div>
    </div>
  `,
})
export class RollingUpdateVisualizerComponent {
  protected readonly COLOR_OLD = COLOR_OLD;
  protected readonly COLOR_NEW = COLOR_NEW;
  protected readonly COLOR_CRASH = COLOR_CRASH;
  protected readonly COLOR_TERM = COLOR_TERM;
  protected readonly COLOR_OK = COLOR_OK;
  protected readonly COLOR_FAIL = COLOR_FAIL;

  protected readonly cfg = signal<SimConfig>({
    replicas: 3,
    maxSurge: 2,
    maxUnavailable: 1,
    minReadySeconds: 0,
    terminationGrace: 10,
    podStartupTime: 8,
    failureRate: 0,
    startupFailureThreshold: 3,
    startupPeriod: 10,
    startupDelay: 0,
    livenessFailureThreshold: 3,
    livenessPeriod: 10,
    livenessDelay: 15,
    speed: 5,
  });

  protected readonly gen = signal<Generation>(1);
  protected readonly revision = signal(1);
  // ReplicaSet revision per generation; bumped on each deploy so the pods'
  // version labels always match the revision shown on the deploy button
  protected readonly revByGen = signal<Record<Generation, number>>({
    1: 1,
    2: 2,
  });
  protected readonly pods = signal<Pod[]>([]);
  protected readonly events = signal<SimEvent[]>([]);

  protected requests = 0;
  protected now = 0;

  private podSeq = 0;
  private eventSeq = 0;
  private nextTrafficAt = TRAFFIC_INTERVAL;
  private lastPulseAt = Number.NEGATIVE_INFINITY;
  private lastTerminationAt = Number.NEGATIVE_INFINITY;
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly counts = computed(() => {
    const pods = this.pods();
    const c = this.cfg();
    const target = this.gen();
    const live = pods.filter(p => p.phase !== 'Terminating');
    const newLive = live.filter(p => p.gen === target);
    const oldLive = live.filter(p => p.gen !== target);
    return {
      live,
      ready: live.filter(p => p.ready),
      available: live.filter(p => this.isAvailable(p, c)).length,
      newLive,
      oldLive,
      oldRemaining:
        oldLive.length +
        pods.filter(p => p.phase === 'Terminating' && p.gen !== target).length,
      newReady: newLive.filter(p => p.ready).length,
      restarts: pods.reduce((sum, p) => sum + p.restarts, 0),
    };
  });

  protected readonly deploying = computed(() => this.counts().oldRemaining > 0);
  protected readonly backends = computed(() => this.counts().ready.length);

  protected readonly statusCells = computed(() => {
    const { live, ready, newLive, oldLive, restarts } = this.counts();
    const desired = this.cfg().replicas;
    return [
      { label: 'desired', value: desired, color: '#ececec' },
      { label: 'pods', value: live.length, color: '#ececec' },
      {
        label: 'ready',
        value: `${ready.length}/${desired}`,
        color: ready.length >= desired ? COLOR_OK : COLOR_FAIL,
      },
      { label: 'updated', value: newLive.length, color: COLOR_NEW },
      { label: 'old', value: oldLive.length, color: COLOR_OLD },
      {
        label: 'restarts',
        value: restarts,
        color: restarts > 0 ? COLOR_CRASH : '#ececec',
      },
    ];
  });

  protected readonly manifest = computed(() => {
    const c = this.cfg();
    const { live, ready, available, newLive } = this.counts();
    const unavailable = Math.max(0, live.length - ready.length);
    return [
      'apiVersion: apps/v1',
      'kind: Deployment',
      'metadata:',
      '  name: akehir-site',
      'spec:',
      `  replicas: ${c.replicas}`,
      `  minReadySeconds: ${c.minReadySeconds}`,
      '  strategy:',
      '    type: RollingUpdate',
      '    rollingUpdate:',
      `      maxSurge: ${c.maxSurge}`,
      `      maxUnavailable: ${c.maxUnavailable}`,
      '  template:',
      '    spec:',
      `      terminationGracePeriodSeconds: ${c.terminationGrace}`,
      '      containers:',
      '        - name: akehir-site',
      '          startupProbe:',
      '            httpGet:',
      '              path: /healthz',
      '              port: 8080',
      `            failureThreshold: ${c.startupFailureThreshold}`,
      `            periodSeconds: ${c.startupPeriod}`,
      `            initialDelaySeconds: ${c.startupDelay}`,
      '          livenessProbe:',
      '            httpGet:',
      '              path: /livez',
      '              port: 8080',
      `            failureThreshold: ${c.livenessFailureThreshold}`,
      `            periodSeconds: ${c.livenessPeriod}`,
      `            initialDelaySeconds: ${c.livenessDelay}`,
      'status:',
      `  replicas: ${live.length}`,
      `  updatedReplicas: ${newLive.length}`,
      `  readyReplicas: ${ready.length}`,
      `  availableReplicas: ${available}`,
      `  unavailableReplicas: ${unavailable}`,
    ].join('\n');
  });

  constructor() {
    this.pods.set(this.seed());
    if (this.isBrowser) {
      const timer = setInterval(() => this.tick(), TICK_MS);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    }
  }

  protected setNum(key: NumKey, event: Event): void {
    const raw = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(raw)) {
      return;
    }
    const value = Math.max(Math.round(raw), 0);
    this.cfg.update(c => ({ ...c, [key]: value }));
  }

  protected setSpeed(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (Number.isFinite(value)) {
      this.cfg.update(c => ({ ...c, speed: value }));
    }
  }

  protected deploy(): void {
    const nextGen: Generation = this.gen() === 1 ? 2 : 1;
    const nextRev = this.revision() + 1;
    this.revByGen.update(r => ({ ...r, [nextGen]: nextRev }));
    this.gen.set(nextGen);
    this.revision.set(nextRev);
    this.log(
      `deployment/akehir-site rollout started → replicaSet-${GEN_HASH[nextGen]} (rev ${nextRev})`,
      COLOR_NEW
    );
  }

  protected reset(): void {
    this.now = 0;
    this.podSeq = 0;
    this.requests = 0;
    this.revision.set(1);
    this.revByGen.set({ 1: 1, 2: 2 });
    this.nextTrafficAt = TRAFFIC_INTERVAL;
    this.lastPulseAt = Number.NEGATIVE_INFINITY;
    this.lastTerminationAt = Number.NEGATIVE_INFINITY;
    this.gen.set(1);
    this.events.set([]);
    this.pods.set(this.seed());
    this.log('deployment reset', '#9a9a9a');
  }

  protected revOf(gen: Generation): number {
    return this.revByGen()[gen];
  }

  protected podStatus(pod: Pod): string {
    if (pod.phase === 'Terminating') {
      return 'Terminating';
    }
    if (pod.containerStartedAt === null) {
      return pod.crashUntil !== null && this.now < pod.crashUntil
        ? 'CrashLoopBackOff'
        : 'ContainerCreating';
    }
    return 'Running';
  }

  protected podReadyText(pod: Pod): string {
    if (!pod.ready) {
      return 'ready ✗';
    }
    const minReady = this.cfg().minReadySeconds;
    const remaining = (pod.readySince ?? this.now) + minReady - this.now;
    return remaining > 0
      ? `ready · avail in ${remaining.toFixed(1)}s`
      : 'ready ✓';
  }

  private isAvailable(pod: Pod, c: SimConfig): boolean {
    return (
      pod.phase !== 'Terminating' &&
      pod.ready &&
      this.now - (pod.readySince ?? this.now) >= c.minReadySeconds
    );
  }

  protected podColor(pod: Pod): string {
    if (pod.phase === 'Terminating') {
      return COLOR_TERM;
    }
    if (pod.containerStartedAt === null) {
      return COLOR_CRASH;
    }
    return pod.gen === 1 ? COLOR_OLD : COLOR_NEW;
  }

  protected progress(pod: Pod): number {
    if (pod.ready) {
      return 100;
    }
    if (pod.containerStartedAt === null) {
      return 0;
    }
    const startupTime = Math.max(this.cfg().podStartupTime, 0.001);
    return Math.min(
      100,
      ((this.now - pod.containerStartedAt) / startupTime) * 100
    );
  }

  protected probeColor(lastAt: number | null, ok: boolean): string {
    if (lastAt === null) {
      return COLOR_NONE;
    }
    if (this.now - lastAt < FLASH_WINDOW) {
      return ok ? COLOR_OK : COLOR_FAIL;
    }
    return ok ? COLOR_OK_DIM : COLOR_FAIL_DIM;
  }

  protected trafficCellColor(pod: Pod): string {
    if (pod.lastTrafficAt === null) {
      return COLOR_NONE;
    }
    if (this.now - pod.lastTrafficAt < FLASH_WINDOW) {
      return COLOR_OK;
    }
    return COLOR_OK_DIM;
  }

  protected trafficColor(): string {
    if (this.now - this.lastPulseAt < FLASH_WINDOW) {
      return COLOR_OK;
    }
    return this.backends() > 0 ? COLOR_OK_DIM : COLOR_FAIL;
  }

  private seed(): Pod[] {
    return Array.from({ length: this.cfg().replicas }, () => {
      const pod = this.spawnPod(1);
      pod.containerStartedAt = 0;
      pod.startupDone = true;
      pod.ready = true;
      pod.readySince = this.now - this.cfg().minReadySeconds;
      pod.nextStartupAt = null;
      pod.nextLiveAt = this.cfg().livenessPeriod;
      return pod;
    });
  }

  private spawnPod(gen: Generation): Pod {
    const id = this.podSeq++;
    const suffix = (id * 7919 + 13).toString(36).slice(0, 5);
    return {
      id,
      name: `akehir-site-${GEN_HASH[gen]}-${suffix}`,
      gen,
      phase: 'Running',
      ready: false,
      readySince: null,
      startupDone: false,
      bornAt: this.now,
      containerStartedAt: this.now + CREATE_DELAY,
      crashUntil: null,
      nextStartupAt: this.now + CREATE_DELAY + this.cfg().startupDelay,
      nextLiveAt: this.now + CREATE_DELAY + this.cfg().livenessDelay,
      lastStartupAt: null,
      lastStartupOk: false,
      lastLiveAt: null,
      lastLiveOk: false,
      startupFails: 0,
      liveFails: 0,
      restarts: 0,
      terminatingAt: null,
      requests: 0,
      lastTrafficAt: null,
    };
  }

  private tick(): void {
    const c = this.cfg();
    this.now += TICK_S * c.speed;

    let pods = this.pods().map(p => ({ ...p }));
    for (const pod of pods) {
      this.updatePod(pod, c);
    }
    pods = pods.filter(
      p =>
        p.phase !== 'Terminating' ||
        this.now - (p.terminatingAt ?? 0) < c.terminationGrace
    );
    pods = this.reconcile(pods, c);
    this.sendTraffic(pods);
    this.pods.set(pods);
  }

  private updatePod(pod: Pod, c: SimConfig): void {
    if (pod.phase === 'Terminating') {
      return;
    }
    if (pod.containerStartedAt === null) {
      if (pod.crashUntil !== null && this.now >= pod.crashUntil) {
        pod.crashUntil = null;
        this.startContainer(pod, c);
      }
      return;
    }
    if (pod.containerStartedAt > this.now) {
      return;
    }
    if (!pod.startupDone) {
      if (c.startupPeriod <= 0) {
        if (this.now - pod.containerStartedAt >= c.podStartupTime) {
          this.markReady(pod);
        }
        return;
      }
      if (pod.nextStartupAt !== null && this.now >= pod.nextStartupAt) {
        const ok =
          this.now - pod.containerStartedAt >= c.podStartupTime &&
          this.roll() >= c.failureRate;
        pod.lastStartupAt = this.now;
        pod.lastStartupOk = ok;
        pod.nextStartupAt = this.now + c.startupPeriod;
        if (ok) {
          this.markReady(pod);
        } else {
          pod.startupFails++;
          if (pod.startupFails >= c.startupFailureThreshold) {
            this.crash(pod, `startup probe failed ${pod.startupFails}×`);
          }
        }
      }
      return;
    }
    if (
      c.livenessPeriod > 0 &&
      pod.nextLiveAt !== null &&
      this.now >= pod.nextLiveAt
    ) {
      const ok = this.roll() >= c.failureRate;
      pod.lastLiveAt = this.now;
      pod.lastLiveOk = ok;
      pod.nextLiveAt = this.now + c.livenessPeriod;
      if (ok) {
        pod.liveFails = 0;
      } else {
        pod.liveFails++;
        if (pod.liveFails >= c.livenessFailureThreshold) {
          this.crash(pod, `liveness probe failed ${pod.liveFails}×`);
        }
      }
    }
  }

  private startContainer(pod: Pod, c: SimConfig): void {
    pod.containerStartedAt = this.now;
    pod.startupDone = false;
    pod.ready = false;
    pod.startupFails = 0;
    pod.liveFails = 0;
    pod.nextStartupAt = this.now + c.startupDelay;
    pod.nextLiveAt = this.now + c.livenessDelay;
  }

  private markReady(pod: Pod): void {
    pod.startupDone = true;
    pod.ready = true;
    pod.readySince = this.now;
    pod.nextStartupAt = null;
    this.log(`pod/${pod.name} ready`, COLOR_OK);
  }

  private crash(pod: Pod, reason: string): void {
    pod.ready = false;
    pod.readySince = null;
    pod.startupDone = false;
    pod.containerStartedAt = null;
    pod.crashUntil = this.now + BACKOFF;
    pod.nextStartupAt = null;
    pod.nextLiveAt = null;
    pod.restarts++;
    this.log(
      `pod/${pod.name} ${reason} → kill container, restart #${pod.restarts} (backoff ${BACKOFF}s)`,
      COLOR_FAIL
    );
  }

  private reconcile(pods: Pod[], c: SimConfig): Pod[] {
    const target = this.gen();
    const bothZero = c.maxSurge === 0 && c.maxUnavailable === 0;
    const surge = bothZero ? 1 : c.maxSurge;
    const unavailableBudget = bothZero ? 1 : c.maxUnavailable;

    const live = pods.filter(p => p.phase !== 'Terminating');
    const newPods = live.filter(p => p.gen === target);
    const oldPods = live.filter(p => p.gen !== target);

    let created = 0;
    while (
      live.length + created < c.replicas + surge &&
      newPods.length + created < c.replicas
    ) {
      const pod = this.spawnPod(target);
      pods.push(pod);
      live.push(pod);
      newPods.push(pod);
      created++;
      this.log(
        `pod/${pod.name} created (replicaSet-${GEN_HASH[target]})`,
        '#9a9a9a'
      );
    }

    if (this.now - this.lastTerminationAt < DELETE_COOLDOWN) {
      return pods;
    }
    if (oldPods.length > 0) {
      // Kubernetes checks the maxUnavailable budget against the total
      // Available replicas of BOTH replica sets: ready (and minReadySeconds-
      // stable) new pods create the headroom to bring old pods down, which
      // is what keeps multi-batch rollouts (maxSurge + maxUnavailable <
      // replicas) moving instead of deadlocking. Replacing a not-ready old
      // pod is likewise only allowed while the remaining pods still satisfy
      // the budget — when everything is crashing, the rollout stalls in
      // CrashLoopBackOff instead of churning fresh pods.
      const available = live.filter(p => this.isAvailable(p, c)).length;
      const desiredAvailable = c.replicas - unavailableBudget;
      const oldAvailable = oldPods.filter(p => this.isAvailable(p, c));
      const victim =
        oldAvailable.length > 0 && available - 1 >= desiredAvailable
          ? oldAvailable[0]
          : available >= desiredAvailable
            ? oldPods.find(p => !p.ready)
            : undefined;
      if (victim) {
        this.terminate(victim);
      }
      return pods;
    }
    if (live.length > c.replicas) {
      const victim = [...live].sort((a, b) => b.bornAt - a.bornAt)[0];
      if (victim) {
        this.terminate(victim);
      }
    }
    return pods;
  }

  private terminate(pod: Pod): void {
    if (pod.phase === 'Terminating') {
      return;
    }
    pod.phase = 'Terminating';
    pod.ready = false;
    pod.readySince = null;
    pod.terminatingAt = this.now;
    this.lastTerminationAt = this.now;
    this.log(
      `pod/${pod.name} terminating (grace period ${this.cfg().terminationGrace}s)`,
      COLOR_TERM
    );
  }

  private sendTraffic(pods: Pod[]): void {
    if (this.now < this.nextTrafficAt) {
      return;
    }
    this.nextTrafficAt = this.now + TRAFFIC_INTERVAL;
    const candidates = pods.filter(p => p.phase !== 'Terminating' && p.ready);
    if (candidates.length === 0) {
      return;
    }
    const pod = candidates[Math.floor(Math.random() * candidates.length)];
    pod.requests++;
    pod.lastTrafficAt = this.now;
    this.requests++;
    this.lastPulseAt = this.now;
  }

  private roll(): number {
    return Math.random() * 100;
  }

  private log(msg: string, color: string): void {
    const at = `${this.now.toFixed(1)}s`;
    this.events.update(events =>
      [...events, { id: this.eventSeq++, at, msg, color }].slice(-11).reverse()
    );
  }
}
