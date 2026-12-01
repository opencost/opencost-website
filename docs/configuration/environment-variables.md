---
sidebar_position: 8
title: Environment Variables
---

# Environment Variables

OpenCost reads most of its settings from environment variables on the `opencost` container. This page lists the variables that are most useful to operators, with their default values.

The list is not exhaustive. Internal and test-only variables are left out. The source of truth is the code, mainly these packages:

* [`core/pkg/env`](https://github.com/opencost/opencost/tree/develop/core/pkg/env)
* [`pkg/env`](https://github.com/opencost/opencost/tree/develop/pkg/env)
* [`modules/prometheus-source/pkg/env`](https://github.com/opencost/opencost/tree/develop/modules/prometheus-source/pkg/env)
* [`modules/collector-source/pkg/env`](https://github.com/opencost/opencost/tree/develop/modules/collector-source/pkg/env)

Value formats:

* Booleans accept `true` or `false`. An empty or invalid value falls back to the default.
* Durations use Go duration syntax, such as `30s`, `2m` or `1h`.
* Lists are comma-separated.

## Setting environment variables

### With Helm

Many variables already have a dedicated value in the [OpenCost Helm chart](https://github.com/opencost/opencost-helm-chart/blob/main/charts/opencost/values.yaml). For example, `opencost.prometheus.*` sets the Prometheus connection and `opencost.cloudCost.*` sets the Cloud Costs variables. Use the chart value when one exists.

For any other variable, use `opencost.exporter.extraEnv`. It is a map of variable names to values:

```yaml
opencost:
  exporter:
    extraEnv:
      PROMETHEUS_HEADER_X_SCOPE_ORGID: my-tenant
      UTC_OFFSET: "+02:00"
```

To load variables from an existing ConfigMap or Secret, use `opencost.exporter.extraEnvFrom`:

```yaml
opencost:
  exporter:
    extraEnvFrom:
      - secretRef:
          name: opencost-env-secret
```

The kube-state-metrics variables have their own chart values:

```yaml
opencost:
  metrics:
    kubeStateMetrics:
      emitKsmV1Metrics: false      # EMIT_KSM_V1_METRICS
      emitKsmV1MetricsOnly: true   # EMIT_KSM_V1_METRICS_ONLY
      emitPodAnnotations: true     # EMIT_POD_ANNOTATIONS_METRIC
      emitNamespaceAnnotations: true # EMIT_NAMESPACE_ANNOTATIONS_METRIC
```

### With a Kubernetes manifest

If you manage the Deployment yourself, add the variables to the `env` list of the `opencost` container:

```yaml
spec:
  template:
    spec:
      containers:
        - name: opencost
          env:
            - name: PROMETHEUS_SERVER_ENDPOINT
              value: "http://prometheus-server.prometheus-system.svc:80"
            - name: EMIT_KSM_V1_METRICS
              value: "false"
```

You can also patch a running Deployment. Note that a later `helm upgrade` will overwrite this change.

```sh
kubectl set env deployment/opencost -n opencost -c opencost EMIT_KSM_V1_METRICS=false
```

### With Docker

Pass each variable with `-e`:

```sh
docker run -e CLOUD_COST_ENABLED=true -p 9003:9003 ghcr.io/opencost/opencost:latest
```

## General

| Variable | Default | Description |
|---|---|---|
| `API_PORT` | `9003` | Port for the OpenCost API. |
| `CLUSTER_ID` | empty | Identifier for this cluster. Added to emitted metrics and used to tell clusters apart. |
| `CONFIG_PATH` | `/var/configs` | Directory for configuration files, such as `cloud-integration.json`. |
| `INSTALL_NAMESPACE` | `opencost` | Namespace OpenCost is installed in. |
| `UTC_OFFSET` | empty | UTC offset used when building time windows, in the form `+HH:MM` or `-HH:MM`. |
| `KUBERNETES_RESOURCE_ACCESS` | `true` | Set to `false` if OpenCost has no access to Kubernetes resources. |
| `ALLOCATION_NODE_LABELS_ENABLED` | `true` | Include node labels in allocation data. |
| `ASSET_INCLUDE_LOCAL_DISK_COST` | `true` | Include node local disks, and PVs from the local static provisioner, in asset costs. |
| `INGEST_POD_UID` | `false` | Include the pod UID in allocation pod keys. Helps when pod names are reused. |
| `CARBON_ESTIMATES_ENABLED` | `false` | Enable carbon cost estimates. |
| `ADMIN_TOKEN` | empty | Token required for admin write operations, such as cloud configuration endpoints. |
| `PPROF_ENABLED` | `false` | Expose Go pprof debug endpoints under `/debug/pprof/`. |

## Logging

| Variable | Default | Description |
|---|---|---|
| `LOG_LEVEL` | `info` | Log level, such as `trace`, `debug`, `info`, `warn` or `error`. |
| `LOG_FORMAT` | `pretty` | Log format. Either `pretty` or `JSON`. |
| `LOG_EXCLUDE` | empty | Comma-separated substrings. Log messages that contain any of them are dropped. |
| `DISABLE_LOG_COLOR` | `false` | Disable colored output in `pretty` format. |

## Prometheus connection

| Variable | Default | Description |
|---|---|---|
| `PROMETHEUS_SERVER_ENDPOINT` | empty | URL of the Prometheus API. In sharded setups, point this at a global query endpoint such as Thanos Query, Cortex or Mimir. |
| `PROMETHEUS_HEADER_X_SCOPE_ORGID` | empty | Value for the `X-Scope-OrgID` header, used with Mimir or Cortex. |
| `DB_BASIC_AUTH_USERNAME` | empty | Basic auth user name for Prometheus. |
| `DB_BASIC_AUTH_PW` | empty | Basic auth password for Prometheus. |
| `DB_BEARER_TOKEN` | empty | Bearer token for Prometheus. |
| `PROM_MTLS_AUTH_CA_FILE` | empty | CA file for mTLS to Prometheus. mTLS is used only when all three mTLS files are set. |
| `PROM_MTLS_AUTH_CRT_FILE` | empty | Client certificate file for mTLS. |
| `PROM_MTLS_AUTH_KEY_FILE` | empty | Client key file for mTLS. |
| `INSECURE_SKIP_VERIFY` | `false` | Skip TLS certificate checks when calling Prometheus. |
| `KUBE_RBAC_PROXY_ENABLED` | `false` | Authenticate to Prometheus through kube-rbac-proxy with the pod's service account token. |
| `PROMETHEUS_QUERY_TIMEOUT` | `120s` | Timeout for a Prometheus query. |
| `PROMETHEUS_KEEP_ALIVE` | `120s` | Keep-alive for Prometheus connections. |
| `PROMETHEUS_TLS_HANDSHAKE_TIMEOUT` | `10s` | TLS handshake timeout for Prometheus. |
| `PROMETHEUS_QUERY_RESOLUTION_SECONDS` | `300` | Query resolution in seconds. Lower is more accurate but costs more. |
| `PROMETHEUS_MAX_QUERY_DURATION_MINUTES` | `1440` | Longest time range sent in one query. Longer ranges are split. |
| `MAX_QUERY_CONCURRENCY` | `5` | Maximum parallel Prometheus queries. A value of `0` or less uses the number of CPUs. |
| `PROMETHEUS_RETRY_ON_RATE_LIMIT` | `true` | Retry on HTTP 429, or on HTTP 400 with `ThrottleException` (for example Amazon Managed Prometheus). |
| `PROMETHEUS_RETRY_ON_RATE_LIMIT_MAX_RETRIES` | `5` | Maximum retries for rate-limited queries. |
| `PROMETHEUS_RETRY_ON_RATE_LIMIT_DEFAULT_WAIT` | `100ms` | Wait between retries when the response has no `Retry-After` header. |
| `PROM_CLUSTER_ID_LABEL` | `cluster_id` | Prometheus label that holds the cluster ID. |
| `CURRENT_CLUSTER_ID_FILTER_ENABLED` | `false` | Filter all queries to the current `CLUSTER_ID`. Useful when several clusters share one Prometheus. |
| `KUBECOST_SCRAPE_INTERVAL` | unset | Scrape interval of the OpenCost job. When unset, OpenCost reads it from the Prometheus config, or uses `1m`. |
| `KUBECOST_JOB_NAME` | `kubecost` | Prometheus job name that scrapes OpenCost metrics. Used to look up the scrape interval. |

## Collector data source

The collector data source lets OpenCost run without Prometheus.

| Variable | Default | Description |
|---|---|---|
| `COLLECTOR_DATA_SOURCE_ENABLED` | `false` | Use the built-in collector instead of Prometheus. |
| `COLLECTOR_SCRAPE_INTERVAL` | `30s` | How often the collector scrapes. |
| `COLLECTOR_RESOLUTION_10M_RETENTION` | `36` | Number of 10-minute blocks to keep. |
| `COLLECTOR_RESOLUTION_1H_RETENTION` | `49` | Number of 1-hour blocks to keep. |
| `COLLECTOR_RESOLUTION_1D_RETENTION` | `15` | Number of 1-day blocks to keep. |
| `NETWORK_PORT` | `3001` | Port of the network costs pods that the collector scrapes. |

If a `COLLECTOR_` retention variable is not set, OpenCost also checks the same name without the prefix, such as `RESOLUTION_1H_RETENTION`.

## Metrics emission

These variables control which metrics OpenCost exports on `/metrics`.

| Variable | Default | Description |
|---|---|---|
| `EMIT_KSM_V1_METRICS` | `true` | Emit the kube-state-metrics style metrics that OpenCost needs, for nodes, namespaces, deployments, pods, PVs, PVCs and jobs. Set to `false` if you run kube-state-metrics and do not want duplicates. |
| `EMIT_KSM_V1_METRICS_ONLY` | `false` | Only applies when `EMIT_KSM_V1_METRICS` is `false`. Emits only the KSM v1 metrics that KSM v2 removed by default (node, namespace, pod labels and PV metrics). |
| `EMIT_DEPRECATED_METRICS` | `false` | Also emit deprecated metrics, such as `kube_pod_container_resource_limits` and `kube_pod_status_phase`. |
| `EMIT_POD_ANNOTATIONS_METRIC` | `false` | Emit `kube_pod_annotations`. |
| `EMIT_NAMESPACE_ANNOTATIONS_METRIC` | `false` | Emit `kube_namespace_annotations`. |
| `METRICS_CONFIGMAP_NAME` | `metrics-config` | ConfigMap that lists metrics to disable. |
| `METRICS_EMITTER_QUERY_WINDOW` | `2m` | Time window the metrics emitter queries for cost data. |

The collector data source also reads these. Each one turns a labels or annotations metric on or off:

| Variable | Default |
|---|---|
| `EMIT_DEPLOYMENT_LABELS_METRIC` | `true` |
| `EMIT_DEPLOYMENT_ANNOTATIONS_METRIC` | `false` |
| `EMIT_STATEFULSET_LABELS_METRIC` | `true` |
| `EMIT_STATEFULSET_ANNOTATIONS_METRIC` | `false` |
| `EMIT_DAEMONSET_LABELS_METRIC` | `true` |
| `EMIT_DAEMONSET_ANNOTATIONS_METRIC` | `false` |
| `EMIT_JOB_LABELS_METRIC` | `true` |
| `EMIT_JOB_ANNOTATIONS_METRIC` | `false` |
| `EMIT_CRONJOB_LABELS_METRIC` | `true` |
| `EMIT_CRONJOB_ANNOTATIONS_METRIC` | `false` |
| `EMIT_REPLICASET_LABELS_METRIC` | `true` |
| `EMIT_REPLICASET_ANNOTATIONS_METRIC` | `false` |

## Cloud provider and pricing

See the [provider pages](configuration.md) for full setup steps.

| Variable | Default | Description |
|---|---|---|
| `CLOUD_PROVIDER` | empty | Force a provider when OpenCost cannot detect one from the nodes. Values: `AWS`, `Azure`, `GCP`, `Alibaba`, `Oracle`, `Scaleway`, `OTC`, `OVH`, `STACKIT`, `CSV`. |
| `CLOUD_PROVIDER_API_KEY` | empty | API key for the GCP pricing API. Also used as a fallback token for DigitalOcean. |
| `PRICING_CONFIGMAP_NAME` | `pricing-configs` | ConfigMap that holds custom pricing. |
| `REGION_OVERRIDE_LIST` | empty | Comma-separated regions to load prices for. Used by Azure, Oracle and OVH. |
| `PROVIDER_PRICING_URL` | provider URL | Pricing API URL for Oracle and DigitalOcean. Useful in air-gapped setups. |
| `AWS_ACCESS_KEY_ID` | empty | AWS access key. |
| `AWS_SECRET_ACCESS_KEY` | empty | AWS secret key. |
| `AWS_CLUSTER_ID` | empty | AWS cluster name to use if it cannot be found otherwise. |
| `AWS_PRICING_URL` | empty | Alternative URL for AWS pricing data. For air-gapped setups. |
| `AWS_ECS_PRICING_URL` | empty | Alternative URL for Amazon ECS pricing data. For air-gapped setups. |
| `ALIBABA_ACCESS_KEY_ID` | empty | Alibaba Cloud access key. |
| `ALIBABA_SECRET_ACCESS_KEY` | empty | Alibaba Cloud secret key. |
| `AZURE_OFFER_ID` | empty | Azure offer ID used to pick prices. |
| `AZURE_BILLING_ACCOUNT` | empty | Azure billing account. When set, customer prices come from the consumption price sheet API. |
| `AZURE_LOCALE` | `en-US` | Azure rate card locale. |
| `AZURE_CURRENCY` | empty | Azure rate card currency. Overrides the currency in the config. |
| `AZURE_REGION_INFO` | empty | Azure rate card region. Overrides the region in the config. |
| `DIGITALOCEAN_ACCESS_TOKEN` | empty | DigitalOcean API token. |
| `OVH_SUBSIDIARY` | `FR` | OVHcloud subsidiary used for pricing. |
| `OVH_MONTHLY_NODEPOOLS` | empty | Comma-separated OVHcloud node pools billed monthly. |
| `USE_CUSTOM_PROVIDER` | `false` | Skip provider detection and use custom pricing. |
| `USE_CSV_PROVIDER` | `false` | Read prices from a CSV file instead of the detected provider. |
| `CSV_PATH` | empty | Path or key of the pricing CSV file. |
| `CSV_REGION` | empty | Region of the S3 bucket that holds the CSV file. |
| `CSV_ENDPOINT` | empty | S3-compatible endpoint for the CSV file, if not AWS S3. |

## Cloud Costs

See [Cloud Costs](configuration.md#cloud-costs).

| Variable | Default | Description |
|---|---|---|
| `CLOUD_COST_ENABLED` | `false` | Enable Cloud Costs. Reads `cloud-integration.json` from `CONFIG_PATH`. |
| `CLOUD_COST_REFRESH_RATE_HOURS` | `6` | How often, in hours, Cloud Costs are refreshed. |
| `CLOUD_COST_QUERY_WINDOW_DAYS` | `7` | Size, in days, of each billing data query. Longer ranges are split into windows of this size. |
| `CLOUD_COST_RUN_WINDOW_DAYS` | `3` | Days before the last covered time that each refresh re-fetches. |
| `CLOUD_COST_MONTH_TO_DATE_INTERVAL` | `6` | Every Nth refresh re-fetches the whole month to date. |
| `CLOUD_COST_RESOLUTION_1D_RETENTION` | `30` | Days of daily Cloud Costs data to keep. Falls back to `RESOLUTION_1D_RETENTION`. |
| `CLOUD_COST_PV_RETENTION` | `2` | Days to keep downloaded Azure billing files. |
| `AZURE_DOWNLOAD_BILLING_DATA_TO_DISK` | `true` | Write Azure billing data to disk instead of holding it in memory. |
| `CUSTOM_COST_ENABLED` | `false` | Enable custom costs from plugins. |
| `CUSTOM_COST_QUERY_WINDOW_DAYS` | `7` | Days of custom cost data fetched per query. |
| `PLUGIN_CONFIG_DIR` | `/opt/opencost/plugin/config` | Directory with plugin configuration. |
| `PLUGIN_EXECUTABLE_DIR` | `/opt/opencost/plugin/bin` | Directory with plugin binaries. |

## CSV export

| Variable | Default | Description |
|---|---|---|
| `EXPORT_CSV_FILE` | empty | Path of the CSV export file. Export is off when empty. |
| `EXPORT_CSV_LABELS_LIST` | empty | Comma-separated labels to include as columns. |
| `EXPORT_CSV_LABELS_ALL` | `false` | Include all labels as columns. |
| `EXPORT_CSV_MAX_DAYS` | `90` | Maximum days of data to export. |

## Custom node labels

| Variable | Default | Description |
|---|---|---|
| `EXTERNAL_NODELABELS_CONFIG_MAP_NAME` | empty | ConfigMap with extra node labels. Setting it turns the feature on. |
| `EXTERNAL_NODELABELS_NAMESPACE` | empty | Namespace of that ConfigMap. Defaults to the OpenCost namespace. |
| `EXTERNAL_NODELABELS_KEY` | empty | Data key that holds a YAML document, for block-scalar ConfigMaps. |
| `EXTERNAL_NODELABELS_ROUTE` | empty | Dot-separated path to the labels inside that YAML document. |

## Node stats

| Variable | Default | Description |
|---|---|---|
| `NODESTATS_FORCE_KUBE_PROXY` | `false` | Reach node stats through the Kubernetes API proxy. |
| `NODESTATS_LOCAL_PROXY` | empty | Local proxy endpoint for node stats. |
| `NODESTATS_INSECURE` | `false` | Skip TLS checks for node stats. |
| `NODESTATS_CERT_FILE` | empty | Client certificate file for node stats. |
| `NODESTATS_KEY_FILE` | empty | Client key file for node stats. |

## MCP server

See [MCP Server](../integrations/mcp.md).

| Variable | Default | Description |
|---|---|---|
| `MCP_SERVER_ENABLED` | `false` | Enable the MCP server. |
| `MCP_HTTP_PORT` | `8081` | Port for the MCP server. |
| `MCP_QUERY_TIMEOUT_SECONDS` | `60` | Timeout for MCP queries. Minimum is 1 second. |

## Inference costs

| Variable | Default | Description |
|---|---|---|
| `INFERENCE_COST_ENABLED` | `false` | Enable the inference cost collector. |
| `INFERENCE_MODEL_LABEL` | `llm-d.ai/model` | Pod label that holds the model name. |
| `INFERENCE_SHARED_INFRA_LABEL` | `llm-d.ai/inference-shared` | Label key that marks shared inference pods. |
| `INFERENCE_SHARED_INFRA_LABEL_VALUE` | `true` | Label value that marks shared inference pods. |
| `INFERENCE_COLLECTION_INTERVAL` | `2m` | How often inference costs are collected. |
