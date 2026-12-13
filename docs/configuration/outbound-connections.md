---
sidebar_position: 9
title: Outbound Connections and Air-Gapped Installs
---

# Outbound Connections and Air-Gapped Installs

This page lists the network connections that OpenCost makes, and the setting that changes or turns off each one. It then shows how to run OpenCost behind an HTTP proxy, and in a cluster with no internet access.

## Connections inside the cluster

| Destination | Address | When | Setting |
| --- | --- | --- | --- |
| Kubernetes API server | From the pod's in-cluster configuration | Always | `KUBECONFIG`, when running outside a cluster |
| Prometheus | `PROMETHEUS_SERVER_ENDPOINT` | Prometheus data source (default) | Helm: `opencost.prometheus.internal.*` or `opencost.prometheus.external.url` |
| Thanos Query | `THANOS_QUERY_URL` | When Thanos is enabled | Helm: `opencost.prometheus.thanos.*` |
| Kubelet `/stats/summary` on each node | Node `InternalIP`, kubelet port | Collector data source | `NODESTATS_FORCE_KUBE_PROXY=true` sends these requests through the API server instead. Fargate nodes always go through the API server. |
| DCGM exporter pods | Pod IP, port 9400, `/metrics` | Collector data source, for running pods whose `app`, `app.kubernetes.io/name` or `app.kubernetes.io/component` label contains `dcgm-exporter` | None |
| Network cost pods | Pod IP, `NETWORK_PORT` (default 3001), `/metrics` | Collector data source, for running pods labelled `app.kubernetes.io/name=network-costs` and `app.kubernetes.io/instance=kubecost` | Helm: `opencost.exporter.collectorDataSource.networkPort` |

## Connections outside the cluster

OpenCost detects the cloud provider from the nodes, and downloads prices from that provider. [Cloud Costs](/docs/configuration/#cloud-costs) and [plugins](/docs/integrations/plugins) are off by default.

### Cloud pricing

These connections are made by the provider that OpenCost detects. To make none of them, use [custom pricing](#pricing-without-internet-access).

| Provider | Hosts | Used for | Override |
| --- | --- | --- | --- |
| AWS | `pricing.us-east-1.amazonaws.com` (China regions: `pricing.cn-north-1.amazonaws.com.cn`) | EC2 price list, and the ECS price list for Fargate nodes | `AWS_PRICING_URL`, `AWS_ECS_PRICING_URL` |
| AWS | `ec2.<region>.amazonaws.com` | Spot price history, for spot nodes that have no spot data feed price | None |
| AWS | Amazon S3 | Spot data feed, when `awsSpotDataBucket` is set | Leave `awsSpotDataBucket` unset |
| AWS | Amazon Athena and Amazon S3 | Reserved instance and Savings Plans data, when `athenaBucketName` is set | Leave `athenaBucketName` unset |
| AWS | `sts.<region>.amazonaws.com` | Credentials, when OpenCost assumes a role or uses IRSA | None |
| Azure | `management.azure.com`, `login.microsoftonline.com` | Rate Card, with the Azure credentials from the pricing configuration or the environment | None |
| Azure | `management.azure.com`, and the download URL that the API returns | Price Sheet, when `azureBillingAccount` is set | Leave `azureBillingAccount` unset |
| Azure | `prices.azure.com` | Retail prices, for nodes that have no Rate Card or Price Sheet price | None |
| GCP | `cloudbilling.googleapis.com` | Compute Engine SKU prices | None |
| GCP | `compute.googleapis.com` | Committed use discounts | None |
| GCP | `oauth2.googleapis.com`, and the metadata server | Credentials | None |
| Oracle Cloud | `apexapps.oracle.com` | Price list | `PROVIDER_PRICING_URL` |
| Alibaba Cloud | `ecs.aliyuncs.com` | Instance and disk prices | None |
| DigitalOcean | None | No request is made. OpenCost prices nodes from rates built into the code for each Droplet type, and volumes and load balancers at fixed rates. Setting `DIGITALOCEAN_ACCESS_TOKEN` does not change this. | Not needed |
| Open Telekom Cloud | `calculator.otc-service.com` | Price list | None |
| OVHcloud | `eu.api.ovh.com` | Public cloud catalog | None |
| Scaleway | `api.scaleway.com` | Instance types and prices | None |
| STACKIT | `pim.api.stackit.cloud` | Price list | None |

### Cloud Costs

Cloud Costs reads billing data from the sources in `cloud-integration.json`. It is off unless `CLOUD_COST_ENABLED=true` (Helm: `opencost.cloudCost.enabled`). Each source connects to:

| Source | Hosts |
| --- | --- |
| AWS Athena | Amazon Athena and Amazon S3 in the configured region, and AWS STS for role-based credentials |
| AWS S3 (Cost and Usage Report) | Amazon S3 in the configured region |
| Azure Storage | `<storage account>.blob.core.windows.net` (`.blob.core.usgovcloudapi.net` or `.blob.core.chinacloudapi.cn` in those clouds), and `login.microsoftonline.com` for Microsoft Entra ID credentials |
| GCP BigQuery | `bigquery.googleapis.com`, and `oauth2.googleapis.com` or the metadata server for credentials |
| Oracle Cloud Usage API | `usageapi.<region>.oci.oraclecloud.com` |
| Alibaba Cloud | `business.aliyuncs.com` |
| STACKIT Cost API | `cost.api.stackit.cloud` |
| IBM Cloud Usage Reports | `billing.cloud.ibm.com` |

### Plugins

When `plugins.enabled` is `true` in the Helm chart, an init container downloads the plugin binaries:

- `api.github.com`, to find the latest release of `opencost/opencost-plugins`. Set `plugins.version` to a release tag to skip this request.
- `github.com`, which redirects to `release-assets.githubusercontent.com`, for each plugin binary.

Set `plugins.install.enabled: false` to remove the init container. Each plugin then calls its vendor's API, for example Datadog, MongoDB Atlas or OpenAI.

### Exports and storage

| Destination | When |
| --- | --- |
| The S3, Google Cloud Storage or Azure Blob Storage URL in `EXPORT_CSV_FILE` | [CSV export](/docs/integrations/csv-export) to a bucket |
| The bucket in `CONFIG_PATH/federated-store.yaml` | Bucket storage for collector data |

### Currency exchange rates

OpenCost does not call any currency exchange-rate API.

## Using an HTTP proxy

OpenCost is written in Go. It reads the standard proxy variables `HTTPS_PROXY`, `HTTP_PROXY` and `NO_PROXY` (or their lowercase forms):

- `HTTPS_PROXY` is used for `https://` URLs, and `HTTP_PROXY` for `http://` URLs.
- `NO_PROXY` is a comma-separated list of hosts, domain suffixes (such as `.svc`) and CIDR ranges (such as `10.0.0.0/8`) that are reached directly.
- Requests to `localhost` and loopback addresses are never sent to the proxy.

The Kubernetes client, the Prometheus client, the cloud provider SDKs, and the pricing and storage clients all use these variables. Two kinds of connection never use the proxy: direct connections to the kubelet, and requests to the GCP metadata server.

Set the variables with `opencost.exporter.extraEnv` in the Helm chart:

```yaml
opencost:
  exporter:
    extraEnv:
      HTTPS_PROXY: http://proxy.example.com:3128
      NO_PROXY: "10.96.0.0/12,10.244.0.0/16,.svc,.cluster.local,169.254.169.254,169.254.170.23"
```

`NO_PROXY` must cover every destination inside the cluster:

- **The Kubernetes API server.** In a pod, OpenCost reaches it at the IP address in `KUBERNETES_SERVICE_HOST`. Include that address or your service CIDR.
- **Prometheus**, and Thanos if you use it. `.svc` and `.cluster.local` cover in-cluster service names.
- **The pod CIDR**, if you set `HTTP_PROXY` and use the collector data source, which scrapes pods over `http://`.
- **The cloud instance metadata addresses**, if your credentials come from them. These are `169.254.169.254` for instance metadata, and `169.254.170.23` for the EKS Pod Identity Agent.

Replace the example CIDRs with your cluster's service and pod CIDRs.

If your proxy re-signs TLS traffic, add its CA certificate to the OpenCost trust store with `opencost.updateCaTrust` in the Helm chart.

## Air-gapped installs

In a cluster with no internet access, OpenCost needs only the Kubernetes API, and either Prometheus or the collector data source.

### Mirror the images and the chart

1. List the images that your values deploy:

   ```bash
   helm template opencost oci://ghcr.io/opencost/charts/opencost -f values.yaml | grep 'image:'
   ```

2. Copy each image, and the chart (`oci://ghcr.io/opencost/charts/opencost`), to your registry.
3. Point the chart at your registry:

   ```yaml
   imagePullSecrets:
     - name: <pull secret for your registry>
   opencost:
     exporter:
       image:
         registry: registry.example.com
     ui:
       image:
         registry: registry.example.com
   ```

The chart's default image tags include a digest, so the mirrored images must keep the same digests.

### Pricing without internet access

Choose one of these.

**Custom prices.** Set `USE_CUSTOM_PROVIDER=true`, and leave `CLOUD_PROVIDER` unset. OpenCost then uses the prices you give it, and does not detect the cloud provider or check for a GCP metadata server. Set the prices with `opencost.customPricing`, as shown in [On-Premises](/docs/configuration/on-prem#custom-pricing-using-the-opencost-helm-chart):

```yaml
opencost:
  exporter:
    extraEnv:
      USE_CUSTOM_PROVIDER: "true"
  customPricing:
    enabled: true
    provider: custom
    costModel:
      description: Internal prices
      CPU: 0.031611
      RAM: 0.004237
      storage: 0.00005479452
```

**Prices from a CSV file.** Set `USE_CUSTOM_PROVIDER=true`, `USE_CSV_PROVIDER=true`, and `CSV_PATH` to a file in the container. The file lists a price per node, GPU type or persistent volume. See the [example file](https://github.com/opencost/opencost/blob/develop/configs/pricing_schema.csv). For example, with the CSV in a ConfigMap named `opencost-pricing-csv`:

```yaml
extraVolumes:
  - name: pricing-csv
    configMap:
      name: opencost-pricing-csv
opencost:
  exporter:
    extraEnv:
      USE_CUSTOM_PROVIDER: "true"
      USE_CSV_PROVIDER: "true"
      CSV_PATH: /etc/opencost/pricing/pricing.csv
    extraVolumeMounts:
      - name: pricing-csv
        mountPath: /etc/opencost/pricing
        readOnly: true
```

**A mirrored price list (AWS and Oracle Cloud).** Keep cloud pricing, and serve a copy of the price list inside your network:

- AWS: set `AWS_PRICING_URL` to a copy of `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/<region>/index.json`, or of `.../AmazonEC2/current/index.json` if your nodes are in more than one region. For Fargate nodes, also set `AWS_ECS_PRICING_URL` to a copy of the matching `AmazonECS` file.
- Oracle Cloud: set `PROVIDER_PRICING_URL` to a copy of `https://apexapps.oracle.com/pls/apex/cetools/api/v1/products`.

Refresh the copy when prices change. Other connections in [Cloud pricing](#cloud-pricing) still apply to that provider.

### Turn off the other connections

- Leave Cloud Costs off: `opencost.cloudCost.enabled: false` (the default).
- Leave plugins off: `plugins.enabled: false` (the default).
- Write the [CSV export](/docs/integrations/csv-export), if you use it, to a local path or a bucket inside your network.
- Use Prometheus, or Thanos, inside your network. Or use the collector data source, which needs no Prometheus.
