---
sidebar_position: 10
sidebar_label: TLS
title: Serving OpenCost over TLS
---

# Serving OpenCost over TLS

OpenCost can serve its API, its MCP server and its UI over HTTPS. TLS is off by default. This page covers:

- the [OpenCost API and MCP server](#opencost-api-and-mcp-server) settings;
- the [Helm chart](#helm-chart) values, which mount a certificate Secret and set up the probes, the ServiceMonitor and the UI proxy;
- the [UI image](#ui-image-outside-the-helm-chart) settings, for running the UI outside the Helm chart.

:::info

These options need the following releases or later:

<!-- TODO(maintainer): replace each `<version>` in this list with the first OpenCost, Helm chart and OpenCost UI release that has these options. -->

- OpenCost: `<version>`
- Helm chart: `<version>`
- OpenCost UI: `<version>`

Earlier releases ignore these settings. If you enable TLS in the Helm chart with an earlier OpenCost image, OpenCost keeps serving HTTP, and the HTTPS probes fail.

:::

## OpenCost API and MCP server

Set both of these environment variables on the OpenCost container, or neither:

| Variable | Default | Description |
| --- | --- | --- |
| `TLS_CERT_FILE` | (unset) | Path to a PEM certificate. Intermediate certificates, if any, follow it in the same file. |
| `TLS_KEY_FILE` | (unset) | Path to the PEM private key for `TLS_CERT_FILE`. |

When both are set:

- The API port (`API_PORT`, default `9003`) serves HTTPS only. This includes `/metrics` and `/healthz`.
- The MCP server port (`MCP_HTTP_PORT`, default `8081`) serves HTTPS only, with the same certificate.
- The minimum TLS version is 1.2.
- There is no plain HTTP listener and no redirect. A plain HTTP request to either port gets `400 Bad Request`, with the body `Client sent an HTTP request to an HTTPS server.`

If only one of the variables is set, or the certificate and key cannot be loaded, OpenCost stops at startup with an error that names both variables.

The OpenCost image runs as user `1001`, so that user must be able to read both files.

### Certificate reload

OpenCost reloads the certificate and key when the files change, so a renewed certificate is used without a restart:

- At most once every 10 seconds, when a client connects, OpenCost checks the modification times of both files.
- If either has changed, OpenCost loads the pair again and serves the new certificate.
- If the new pair does not load, for example because only one of the two files has been replaced so far, OpenCost logs a warning, keeps serving the current certificate, and tries again at the next check.

In Kubernetes, mount a `kubernetes.io/tls` Secret as a volume, not with `subPath`. The kubelet then updates the mounted files after the Secret changes, for example when cert-manager renews the certificate. A Secret mounted with `subPath` is not updated.

### Clients

With TLS on, everything that connects to the API or MCP port must use `https://`, and trust the CA that issued the certificate:

- **Prometheus** scraping `/metrics`: set `scheme: https` and a `tls_config`. For example, in a scrape configuration:

  ```yaml
  - job_name: opencost
    honor_labels: true
    scrape_interval: 1m
    scrape_timeout: 10s
    metrics_path: /metrics
    scheme: https
    tls_config:
      ca_file: /etc/prometheus/certs/opencost-ca.crt
      server_name: opencost.opencost.svc
    static_configs:
    - targets:
      - opencost.opencost.svc:9003
  ```

  With the Helm chart's ServiceMonitor, see [Helm chart](#helm-chart).
- **Kubernetes probes** on the API port: set `scheme: HTTPS`. The kubelet does not verify the certificate of an HTTPS probe. The Helm chart does this for you.
- **The OpenCost UI**: its proxy to the API must use HTTPS. The Helm chart does this for you. For the UI image on its own, set `API_SCHEME=https`, as described in [Connecting the UI to an API that serves HTTPS](#connecting-the-ui-to-an-api-that-serves-https).
- **MCP clients**: use an `https://` URL, for example:

  ```json
  {
    "mcpServers": {
      "opencost": {
        "type": "http",
        "url": "https://opencost.opencost.svc.cluster.local:8081"
      }
    }
  }
  ```

- **API clients**, such as `curl`: use an `https://` URL, and a host name that is in the certificate. With `kubectl port-forward`, `curl --resolve` sends the request to `localhost` while checking the certificate for the Service name:

  ```bash
  kubectl -n opencost port-forward service/opencost 9003
  curl --cacert ca.crt --resolve opencost.opencost.svc:9003:127.0.0.1 \
    https://opencost.opencost.svc:9003/healthz
  ```

### Running in Docker

Mount the certificate and key, and set the two variables. Add the other settings from [Running in Docker](../installation/docker.md):

```bash
docker run -d -p 9003:9003 -v /path/to/tls:/tls:ro \
  -e TLS_CERT_FILE=/tls/tls.crt -e TLS_KEY_FILE=/tls/tls.key \
  ghcr.io/opencost/opencost:<version>
```

## Helm chart

The Helm chart has two values for TLS on the API and MCP server:

| Value | Default | Description |
| --- | --- | --- |
| `opencost.exporter.tls.enabled` | `false` | Serve the API and the MCP server over HTTPS only. |
| `opencost.exporter.tls.secretName` | `""` | Name of a `kubernetes.io/tls` Secret in the release namespace. Required when `enabled` is `true`. |

The Secret holds the certificate in `tls.crt` and the private key in `tls.key`. To create one from files:

```bash
kubectl -n opencost create secret tls opencost-tls --cert=tls.crt --key=tls.key
```

Then set:

```yaml
opencost:
  exporter:
    tls:
      enabled: true
      secretName: opencost-tls
```

If `enabled` is `true` and `secretName` is empty, `helm install` and `helm template` fail with a message that asks for `opencost.exporter.tls.secretName`.

When TLS is enabled, the chart:

- mounts the Secret read-only at `/etc/opencost/tls`. It mounts the whole Secret, not with `subPath`, so a renewed certificate reaches the pod;
- sets `TLS_CERT_FILE=/etc/opencost/tls/tls.crt` and `TLS_KEY_FILE=/etc/opencost/tls/tls.key` on the OpenCost container. The API port (`opencost.exporter.apiPort`) and the MCP port (`opencost.mcp.port`) then serve HTTPS only;
- sets `scheme: HTTPS` on the OpenCost container's startup, liveness and readiness probes;
- sets the ServiceMonitor endpoint `scheme` to `https`, whatever `opencost.metrics.serviceMonitor.scheme` is set to;
- points the UI's nginx proxy at `https://` instead of `http://`.

### ServiceMonitor

The chart sets the scheme, but Prometheus must also trust the certificate. Set `opencost.metrics.serviceMonitor.tlsConfig`, for example with the CA from the Secret and a name that is in the certificate:

```yaml
opencost:
  metrics:
    serviceMonitor:
      enabled: true
      tlsConfig:
        serverName: opencost.opencost.svc
        ca:
          secret:
            name: opencost-tls
            key: ca.crt
```

This example needs a `ca.crt` key in the Secret, which some cert-manager issuers fill in. Otherwise, put the CA certificate in its own Secret or ConfigMap. The Secret or ConfigMap must be in the same namespace as the ServiceMonitor.

### UI

The chart's UI proxy encrypts its connection to the API, but it does not verify the API's certificate.

The UI port (`opencost.ui.uiPort`, default `9090`) keeps serving HTTP. The chart mounts its own nginx configuration into the UI container, so the UI image's [TLS settings](#ui-image-outside-the-helm-chart) do not apply. To reach the UI over HTTPS, use an Ingress with a `tls` section (`opencost.ui.ingress.tls`) or a Gateway.

### Ingress and Gateway

If an Ingress controller or a Gateway forwards requests to the API or MCP port, configure it to connect to OpenCost with HTTPS. How you do this depends on the controller.

### cert-manager

[cert-manager](https://cert-manager.io/) can issue the certificate and renew it in the Secret. OpenCost picks up the renewed certificate without a restart. This example is for the release `opencost` in the namespace `opencost`. Replace `my-cluster-issuer` with your issuer:

```yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: opencost-tls
  namespace: opencost
spec:
  secretName: opencost-tls
  dnsNames:
    - opencost
    - opencost.opencost
    - opencost.opencost.svc
    - opencost.opencost.svc.cluster.local
  issuerRef:
    kind: ClusterIssuer
    name: my-cluster-issuer
```

Apply it with `kubectl apply`, or add it to the chart's `extraObjects` list. Then set `opencost.exporter.tls.secretName` to `opencost-tls`.

## UI image outside the Helm chart

When you run the `ghcr.io/opencost/opencost-ui` image yourself, for example with Docker, its nginx configuration is created at startup from environment variables. These settings do not apply when a configuration is mounted at `/etc/nginx/conf.d/default.nginx.conf`, as the Helm chart does.

The UI image runs as user `1001`, so that user must be able to read the certificate, key and CA files.

### Serving the UI over HTTPS

Set both of these variables on the UI container, or neither:

| Variable | Default | Description |
| --- | --- | --- |
| `TLS_CERT_FILE` | (unset) | Absolute path to a PEM certificate, with any intermediate certificates, for the UI port. |
| `TLS_KEY_FILE` | (unset) | Absolute path to the PEM private key for `TLS_CERT_FILE`. |

These variables have the same names as the OpenCost API's, but each container reads its own.

When both are set:

- The UI port (`UI_PORT`, default `9090`) serves HTTPS only, on IPv4 and IPv6. There is no plain HTTP listener and no redirect, so health checks on `/healthz` must use HTTPS too.
- TLS 1.2 and 1.3 are accepted. TLS 1.2 is limited to ECDHE key exchange with AES-GCM or ChaCha20-Poly1305 (Mozilla's "intermediate" configuration), so clients that offer only CBC or RSA key exchange suites cannot connect. TLS 1.3 uses OpenSSL's default suites.
- A plain HTTP request gets nginx's `400 Bad Request` page, which says `The plain HTTP request was sent to HTTPS port`.
- nginx checks the files for changes at most every 60 seconds, and uses a renewed certificate without a restart.

The container stops at startup with an error if only one variable is set, if a path contains characters other than letters, digits, `.`, `_`, `-` and `/`, if a path is not absolute, or if it is not a readable file.

### Connecting the UI to an API that serves HTTPS

| Variable | Default | Description |
| --- | --- | --- |
| `API_SCHEME` | `http` | Set to `https` when the OpenCost API serves HTTPS. Any other value stops the container at startup. |
| `API_CA_FILE` | (unset) | Absolute path to a PEM CA bundle. With `API_SCHEME=https`, nginx verifies the API's certificate against it. |

With `API_SCHEME=https`, nginx connects to `API_SERVER` on `API_PORT` with TLS 1.2 or 1.3, using the same TLS 1.2 suites as the UI port, and sends `API_SERVER` as the server name (SNI). `API_CA_FILE` has the same path and file checks at startup as `TLS_CERT_FILE`.

:::note

Without `API_CA_FILE`, the connection to the API is encrypted, but nginx does not verify the API's certificate. With `API_CA_FILE`, the API's certificate must be valid for the name in `API_SERVER`.

:::

### Docker Compose example

This example runs OpenCost and the UI with HTTPS on both. `api.crt` must be valid for the name `opencost-cost-model`, and `ca.crt` is the CA that issued it. Add the other OpenCost settings from [Running in Docker](../installation/docker.md#docker-compose):

```yaml title="opencost.yml"
name: opencost

services:
  opencost-cost-model:
    image: "ghcr.io/opencost/opencost:<version>"
    ports:
      - "9003:9003"
    volumes:
      - ./tls:/tls:ro
    environment:
      - TLS_CERT_FILE=/tls/api.crt
      - TLS_KEY_FILE=/tls/api.key
  opencost-ui:
    image: "ghcr.io/opencost/opencost-ui:<version>"
    ports:
      - "9090:9090"
    volumes:
      - ./tls:/tls:ro
    environment:
      - API_SERVER=opencost-cost-model
      - API_SCHEME=https
      - API_CA_FILE=/tls/ca.crt
      - TLS_CERT_FILE=/tls/ui.crt
      - TLS_KEY_FILE=/tls/ui.key
```

The UI is then at `https://localhost:9090`, if `ui.crt` is valid for `localhost`.
