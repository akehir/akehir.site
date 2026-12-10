import { Component, ViewEncapsulation } from '@angular/core';
import { BlogEntryContainerComponent } from '../../blog-entry-container.component';
import { RollingUpdateVisualizerComponent } from './rolling-update-visualizer.component';

@Component({
  selector: 'ake-blog-kubernetes-rolling-update-visualizer',
  template: `
    <div>
      <h1>Kubernetes Rolling Update Visualiser</h1>
      <p><em>Published: 2026-12-09</em></p>
      <h2>Introduction</h2>
      <p>
        Below is the a small visual tool to show how a kubernetes rolling update
        functions.
      </p>
      <p>
        I wanted the tool in order to be able to quickly play around with the
        configuration values and get an intuition of how exactly a deployment
        will work.
      </p>
      <p>
        Therefore I asked Qwen Flash Next to quickly build a small visualisation
        for me. The tool is available below.
      </p>
      <p>
        I recommend playing around with the different settings, such as
        replicas, minReadySeconds, maxSurge, maxUnavailable,
        terminationGracePeriodSeconds, initialDelaySeconds. The visualisation
        shows if traffic hits the pod, and which probes are called. This affords
        the development of an intuition on how kubernetes deployments progress.
      </p>
    </div>
    <ake-rolling-update-visualizer></ake-rolling-update-visualizer>
    <ake-blog-entry-container></ake-blog-entry-container>
  `,
  styleUrls: [],
  encapsulation: ViewEncapsulation.None,
  imports: [BlogEntryContainerComponent, RollingUpdateVisualizerComponent],
})
export class KubernetesRollingUpdateVisualizerComponent {}
