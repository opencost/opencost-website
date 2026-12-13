---
sidebar_position: 8
title: Data Storage and Privacy
---

# Data Storage and Privacy

This page lists the data that OpenCost keeps, where it keeps it, how long it keeps it, and how to delete it. It also lists the data that can leave the cluster.

Paths on this page assume the default configuration directory, `CONFIG_PATH=/var/configs`. The Helm chart changes `CONFIG_PATH` to `opencost.customPricing.configPath` (default `/tmp/custom-config`, an `emptyDir` volume) when `opencost.customPricing.enabled` is `true`.

## Overview

| Data | Where | Default retention | How to delete |
| --- | --- | --- | --- |
| [Kubernetes object cache](#in-memory-data) | Memory | Until the pod restarts | Restart the OpenCost pod |
| [Cloud costs](#in-memory-data) | Memory | 30 days (15 with the Helm chart) | Restart the OpenCost pod |
| [Custom costs from plugins](#in-memory-data) | Memory | 30 days daily, 49 hours hourly (15 days daily with the Helm chart) | Restart the OpenCost pod |
| [Collector snapshots](#collector-snapshots) | Bucket, files under `CONFIG_PATH`, or memory | 15 days | Delete the files or bucket prefix |
| [Prometheus metrics](#prometheus-metrics) | Your Prometheus | Set by Prometheus | Use your Prometheus retention and deletion tools |
| [Azure billing downloads](#azure-billing-downloads) | `CONFIG_PATH/db/cloudcost` | 2 days | Delete the directory |
| [Configuration files](#configuration-files) | `CONFIG_PATH` | Until replaced | Delete the files, or the source ConfigMap or Secret |
| [KubeModel export](#kubemodel-export) (off by default) | Same storage as collector snapshots | 30 days daily, 49 hours hourly (15 days daily with the Helm chart) | Delete the files or bucket prefix |
| [CSV export](#csv-export) (off by default) | The file or object in `EXPORT_CSV_FILE` | Never deleted by OpenCost | Delete the file or object |
| [Parquet export](#parquet-export) (separate exporter) | The exporter's bucket or directory | Never deleted by the exporter | Delete the objects |

## In-memory data

OpenCost keeps the following in memory. All of it is lost when the pod restarts.

- **Kubernetes object cache.** OpenCost watches the Kubernetes API and keeps a copy of nodes, namespaces, pods, controllers, services, persistent volumes and claims, and resource quotas. The copy includes names, labels and annotations.
- **Cloud costs.** When `CLOUD_COST_ENABLED=true`, billing data is read into an in-memory store. Days older than `CLOUD_COST_RESOLUTION_1D_RETENTION` are removed (default 30). If that variable is unset, `RESOLUTION_1D_RETENTION` is used instead. The Helm chart sets `RESOLUTION_1D_RETENTION` from `opencost.retention1d` (default 15) or `opencost.dataRetention.dailyResolutionDays`.
- **Custom costs.** When `CUSTOM_COST_ENABLED=true`, results from [plugins](/docs/integrations/plugins) are kept for `CUSTOM_COST_RESOLUTION_1D_RETENTION` days (default 30) and `CUSTOM_COST_RESOLUTION_1H_RETENTION` hours (default 49). These fall back to `RESOLUTION_1D_RETENTION` and `RESOLUTION_1H_RETENTION`, which the Helm chart sets to 15 and 49.

Cloud cost records include account and invoice entity names, service and region, and the billing tags (labels) from your cloud bill.

## Collector snapshots

With the collector data source (`COLLECTOR_DATA_SOURCE_ENABLED=true`, or `opencost.exporter.collectorDataSource.enabled` in the Helm chart), OpenCost scrapes the cluster itself and saves snapshots of what it scraped. The snapshots hold resource usage and Kubernetes metadata: node, namespace, pod, container and controller names, provider IDs, and labels. Annotations and DaemonSet container arguments are stored only when the matching `EMIT_*_ANNOTATIONS_METRIC` or `EMIT_DAEMONSET_ARGUMENTS_METRIC` variable is `true`; see [Prometheus metrics](#prometheus-metrics). Before OpenCost `<version>`, DaemonSet container arguments were always stored.

### Where snapshots are stored

OpenCost picks the first of these that works:

1. **A bucket**, if `CONFIG_PATH/federated-store.yaml` exists and is a valid bucket configuration. See [Storing snapshots in a bucket](#storing-snapshots-in-a-bucket).
2. **Files under `CONFIG_PATH`**, if OpenCost can create that directory.
3. **Memory.** OpenCost logs a warning, and the snapshots are lost when the pod restarts.

The files are written under `<APP_NAME>/<CLUSTER_ID>/collector/`, relative to the bucket or to `CONFIG_PATH`. `APP_NAME` defaults to `Opencost`. The Helm chart sets `CLUSTER_ID` from `opencost.exporter.defaultClusterId` (default `default-cluster`). If `CLUSTER_ID` is empty, OpenCost logs an error and keeps snapshots in memory only.

With the Helm chart's default values, `/var/configs` cannot be created by the container user, so snapshots are kept in memory. With `opencost.cloudIntegrationSecret` or `opencost.cloudIntegrationJSON`, the chart mounts an `emptyDir` volume at `/var/configs`. Snapshots are then written there, and are lost when the pod is deleted.

### Retention

The collector keeps three resolutions:

| Resolution | Environment variable | Default | Helm value |
| --- | --- | --- | --- |
| 10 minutes | `COLLECTOR_RESOLUTION_10M_RETENTION` | 36 (6 hours) | `opencost.exporter.collectorDataSource.retention10m` |
| 1 hour | `COLLECTOR_RESOLUTION_1H_RETENTION` | 49 (49 hours) | `opencost.exporter.collectorDataSource.retention1h` |
| 1 day | `COLLECTOR_RESOLUTION_1D_RETENTION` | 15 (15 days) | `opencost.exporter.collectorDataSource.retention1d` |

Each variable falls back to the same name without the `COLLECTOR_` prefix. Snapshot files older than the longest of the three windows are deleted automatically: 15 days with the defaults.

### Storing snapshots on a persistent volume

Mount the volume at `CONFIG_PATH`. With the Helm chart:

```yaml
podSecurityContext:
  fsGroup: 1001  # the OpenCost image runs as user 1001
opencost:
  exporter:
    collectorDataSource:
      enabled: true
    persistence:
      enabled: true
      mountPath: /var/configs
      storageClass: <an encrypted StorageClass>
      accessMode: ReadWriteOnce
      size: 10Gi
```

This works only when the chart mounts nothing else at `CONFIG_PATH`. It does not work together with `opencost.cloudIntegrationSecret` or `opencost.cloudIntegrationJSON`, which mount their own volume at `/var/configs`, or with `opencost.customPricing.enabled`, which moves `CONFIG_PATH`. In those cases, store the snapshots in a bucket.

### Storing snapshots in a bucket

Put a bucket configuration in `CONFIG_PATH/federated-store.yaml`. It uses the same layout as [Thanos object storage](https://thanos.io/tip/thanos/storage.md/), with the types `S3`, `GCS` and `AZURE`, and an optional `prefix`. For example, for Amazon S3 with the AWS SDK credential chain (IRSA or EKS Pod Identity) and SSE-KMS encryption:

```yaml
type: S3
config:
  bucket: <bucket>
  endpoint: s3.<region>.amazonaws.com
  region: <region>
  aws_sdk_auth: true
  sse_config:
    type: SSE-KMS
    kms_key_id: <KMS key ID>
prefix: opencost
```

For Google Cloud Storage with Application Default Credentials, such as GKE Workload Identity:

```yaml
type: GCS
config:
  bucket: <bucket>
```

Store the file in a Secret, and mount it with the Helm chart's `extraVolumes` and `opencost.exporter.extraVolumeMounts`:

```bash
kubectl create secret generic opencost-federated-store -n opencost --from-file=federated-store.yaml
```

```yaml
extraVolumes:
  - name: federated-store
    secret:
      secretName: opencost-federated-store
opencost:
  exporter:
    extraVolumeMounts:
      - name: federated-store
        mountPath: /var/configs/federated-store.yaml
        subPath: federated-store.yaml
        readOnly: true
```

If you change `CONFIG_PATH`, mount the file at `<CONFIG_PATH>/federated-store.yaml` instead.

### Deleting snapshots

- On a persistent volume: delete `<APP_NAME>/<CLUSTER_ID>/collector/` under `CONFIG_PATH`, or delete the PersistentVolumeClaim. `helm uninstall` deletes the claim that the chart created. Whether the data on the volume is deleted then depends on the StorageClass `reclaimPolicy`.
- In a bucket: delete the objects under `<prefix>/<APP_NAME>/<CLUSTER_ID>/collector/`.
- In memory: restart the pod.

## Prometheus metrics

With the Prometheus data source, OpenCost does not store cost history itself. Prometheus scrapes OpenCost's `/metrics` endpoint, and keeps the data for as long as your Prometheus retention setting says. To delete it, use your Prometheus retention settings or its series deletion API.

<!-- TODO(maintainer): replace `<version>` on this page with the first OpenCost release that has the metric defaults below. -->

Some of these metrics carry Kubernetes metadata as metric labels:

| Metrics | Content | Default | Setting |
| --- | --- | --- | --- |
| `kube_pod_labels`, `kube_namespace_labels`, `kube_node_labels` | Labels | On | Set both `EMIT_KSM_V1_METRICS` and `EMIT_KSM_V1_METRICS_ONLY` to `false` (Helm: `opencost.metrics.kubeStateMetrics.emitKsmV1Metrics` and `emitKsmV1MetricsOnly`) |
| `kube_pod_annotations` | Pod annotations | Off | `EMIT_POD_ANNOTATIONS_METRIC` (Helm: `opencost.metrics.kubeStateMetrics.emitPodAnnotations`) |
| `kube_namespace_annotations` | Namespace annotations | Off | `EMIT_NAMESPACE_ANNOTATIONS_METRIC` (Helm: `opencost.metrics.kubeStateMetrics.emitNamespaceAnnotations`) |
| `deployment_labels`, `statefulset_labels`, `daemonset_labels`, `job_labels`, `cronjob_labels`, `replicaset_labels` | Labels | On | `disabledMetrics` |
| `deployment_annotations`, `statefulset_annotations`, `daemonset_annotations`, `job_annotations`, `cronjob_annotations`, `replicaset_annotations` | Annotations | Off | `EMIT_DEPLOYMENT_ANNOTATIONS_METRIC`, `EMIT_STATEFULSET_ANNOTATIONS_METRIC`, `EMIT_DAEMONSET_ANNOTATIONS_METRIC`, `EMIT_JOB_ANNOTATIONS_METRIC`, `EMIT_CRONJOB_ANNOTATIONS_METRIC`, `EMIT_REPLICASET_ANNOTATIONS_METRIC` |
| `daemonset_arguments` | DaemonSet container arguments | Off | `EMIT_DAEMONSET_ARGUMENTS_METRIC` |
| `service_selector_labels`, `deployment_match_labels`, `statefulSet_match_labels` | Selectors | On | `disabledMetrics` |

`disabledMetrics` is a list in the metrics configuration file, `CONFIG_PATH/metrics.json`, which OpenCost reads at startup:

```json
{
  "disabledMetrics": ["deployment_labels", "statefulset_labels", "service_selector_labels"]
}
```

A metric in `disabledMetrics` stays off even when its `EMIT_*` variable is `true`. The Helm chart has no values for the `EMIT_*` variables in the table except the pod and namespace annotations; set the others with `opencost.exporter.extraEnv`, for example:

```yaml
opencost:
  exporter:
    extraEnv:
      EMIT_DEPLOYMENT_ANNOTATIONS_METRIC: "true"
```

:::note
Before OpenCost `<version>`, the workload annotation metrics and `daemonset_arguments` were on by default with the Prometheus data source, and the `EMIT_*` variables for them had no effect there. On those versions, add the metrics to `disabledMetrics` to turn them off.
:::

The Helm chart creates this configuration from `opencost.metrics.config.disabledMetrics` when `opencost.metrics.config.enabled` is `true`.

<!-- TODO(maintainer): confirm that `opencost.metrics.config` takes effect when `CONFIG_PATH` is the chart default, `/var/configs`. -->

Both data sources use the `EMIT_*_ANNOTATIONS_METRIC` variables and `EMIT_DAEMONSET_ARGUMENTS_METRIC`, which are all off by default. The collector data source also uses the `EMIT_*_LABELS_METRIC` variables, which are on by default (for example `EMIT_DEPLOYMENT_LABELS_METRIC`). With the Prometheus data source, use `disabledMetrics` to turn off workload labels.

## Azure billing downloads

With Azure [Cloud Costs](/docs/configuration/azure#azure-cloud-costs), OpenCost downloads the billing export files to `CONFIG_PATH/db/cloudcost`. Files that have not changed for `CLOUD_COST_PV_RETENTION` days (default 2) are deleted. To keep the files in memory instead, set `AZURE_DOWNLOAD_BILLING_DATA_TO_DISK=false`. To delete them, delete the directory.

## Configuration files

| File in `CONFIG_PATH` | Content | Source |
| --- | --- | --- |
| `<provider>.json`, for example `aws.json` or `default.json` | Pricing configuration. Holds any keys set in the pricing configuration, such as `awsServiceKeySecret`, `azureClientSecret`, `azureStorageAccessKey` or `alibabaServiceKeySecret`. | Written by OpenCost from the pricing ConfigMap (`opencost.customPricing` in the Helm chart) |
| `key.json` | GCP service account key | Copied by OpenCost from `/var/secrets/service-key.json` when that file is mounted |
| `metrics.json` | Metrics configuration | Written by OpenCost from the metrics ConfigMap (`opencost.metrics.config` in the Helm chart) |
| `cloud-integration.json` | [Cloud Costs](/docs/configuration/#cloud-costs) configuration and credentials | Mounted from a Secret by the Helm chart (`opencost.cloudIntegrationSecret` or `opencost.cloudIntegrationJSON`) |
| `federated-store.yaml` | Bucket configuration | Mounted by you; see [Storing snapshots in a bucket](#storing-snapshots-in-a-bucket) |

[Plugin](/docs/integrations/plugins) binaries are in `PLUGIN_EXECUTABLE_DIR` (default `/opt/opencost/plugin/bin`), and plugin configuration is in `PLUGIN_CONFIG_DIR` (default `/opt/opencost/plugin/config`). The Helm chart mounts the plugin configuration from a Secret.

To keep credentials out of these files, use workload identity where your cloud supports it. See [AWS](/docs/configuration/aws), [Azure](/docs/configuration/azure) and [GCP](/docs/configuration/gcp). Values passed to `helm install` are also stored in the Helm release Secret in the release namespace. Prefer existing Secrets, such as `opencost.cloudIntegrationSecret` and `plugins.existingSecret`, over putting credentials in values.

## KubeModel export

When `EXPORT_KUBEMODEL=true` (default `false`), OpenCost writes hourly and daily snapshots of the cluster model to the same storage as collector snapshots, under `<APP_NAME>/<cluster UID>/kubemodel/`. The cluster UID is the UID of the `kube-system` namespace. Daily files are kept for `RESOLUTION_1D_RETENTION` days (default 30) and hourly files for `RESOLUTION_1H_RETENTION` hours (default 49). The Helm chart sets these to 15 and 49.

## CSV export

When `EXPORT_CSV_FILE` is set (Helm: `opencost.exporter.csv_path`), OpenCost appends one row per container per day to that file or object, every day at 00:10 UTC. See [CSV Export](/docs/integrations/csv-export).

- Columns include the date, cluster, namespace, controller, pod and container names.
- Labels are added only if you set `EXPORT_CSV_LABELS_LIST` (one column per label) or `EXPORT_CSV_LABELS_ALL=true` (all labels as JSON).
- On the first run, OpenCost exports up to `EXPORT_CSV_MAX_DAYS` days (default 90) of history.
- OpenCost never deletes rows. To limit retention, delete the file, or use a bucket lifecycle rule.

## Parquet export

The [Parquet exporter](/docs/integrations/parquet-export) runs separately from OpenCost. It writes allocation data from the OpenCost API to a bucket or directory, with one folder per day. The data includes names and labels, and annotations when OpenCost has them. The exporter never deletes data. Use a bucket lifecycle rule to limit retention.

## Encryption at rest

OpenCost does not encrypt the data it writes. Use storage that does:

- For persistent volumes, use a StorageClass that encrypts volumes, for example with your cloud provider's disk encryption and a customer-managed key.
- For buckets, turn on default server-side encryption on the bucket. For S3, you can also set `sse_config` in `federated-store.yaml`, as in the [example above](#storing-snapshots-in-a-bucket).
- For Prometheus, encrypt its storage in the same way.

## Privacy

### Personal data

OpenCost does not ask for personal data. It does copy metadata that you or your cloud provider created, and that metadata may contain personal data:

- Kubernetes object names, labels and annotations, for example an `owner` or `contact` label with a person's name or email address.
- DaemonSet container arguments, when `EMIT_DAEMONSET_ARGUMENTS_METRIC` is `true` (and always before OpenCost `<version>`).
- Cloud account names, invoice entity names and billing tags from your cloud bill.

To limit what OpenCost keeps, turn off the metrics you do not need (see [Prometheus metrics](#prometheus-metrics)), export only the labels you need to CSV, and set retention to the shortest period that meets your needs.

### What leaves the cluster

OpenCost does not send usage data or telemetry to the OpenCost project.

Data leaves the cluster only to destinations that you configure:

- **Cloud pricing and billing APIs.** OpenCost asks for price lists, billing records and cloud resource details, such as regions, instance types, and account and resource IDs. These requests do not include pod, namespace or workload names, labels or annotations.
- **Prometheus**, if it runs outside the cluster or forwards data elsewhere (for example with remote write). It receives the metrics listed in [Prometheus metrics](#prometheus-metrics).
- **A bucket** for collector snapshots or the KubeModel export, if you configure `federated-store.yaml`.
- **The CSV or Parquet export target**, if it is a bucket.
- **Plugins**, which call their vendor's API to fetch costs.
