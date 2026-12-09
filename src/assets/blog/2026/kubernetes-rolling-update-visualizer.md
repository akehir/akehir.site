## Rationale

Kubernetes Rolling Updates can play out very differently based on the values configured.

I wanted a quick way to test various configurations and see how a deployment would play out in order to get a better intuition of kubernetes deployments in practice.

Therefore this small visualizer was built by Qwen Flash next upon my orders.

## The Deployment Example

As a basis for my demo I used the config of my site. It has 3 replicas and a rollingUpdate with a maxSurge of 2 and maxUnavailable of 1 in order to do a quick downtimeless deployment.

The relevant bits of the config are here:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: akehir-site
spec:
  selector:
    matchLabels:
      app: akehir-site
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 2
      maxUnavailable: 1
```

The full live deployment manifest can be seen [here](https://git.akehir.com/akehir/akehir.site/-/blob/master/manifests/deployment.yaml).



## Source

The visualizer is a single Angular component with zero dependencies beyond
Angular signals — the whole simulation is a `setInterval` reconcile loop.

The source can be found [here](https://git.akehir.com/akehir/akehir.site/-/blob/master/src/app/pages/blog/entries/2026/kubernetes-rolling-update-visualizer/rolling-update-visualizer.component.ts).

## References

- https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment
- https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
