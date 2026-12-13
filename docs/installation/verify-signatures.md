---
sidebar_position: 2
title: Verifying Signatures
---

# Verifying Image and Chart Signatures

OpenCost signs its container images and its Helm chart with [Sigstore cosign](https://github.com/sigstore/cosign) keyless signing in GitHub Actions. Each signature has a short-lived certificate that names the GitHub Actions workflow that made it. The signature is recorded in the public [Rekor](https://github.com/sigstore/rekor) transparency log.

To check a signature, install [cosign](https://github.com/sigstore/cosign/releases) 2.0 or later, and give it the expected certificate identity and OIDC issuer.

## Signer identities

The OIDC issuer for every artifact is `https://token.actions.githubusercontent.com`.

| Artifact | Certificate identity |
| --- | --- |
| `ghcr.io/opencost/opencost`, releases | `https://github.com/opencost/opencost/.github/workflows/build-and-publish-release.yml@refs/tags/v<version>` |
| `ghcr.io/opencost/opencost`, `develop` builds | `https://github.com/opencost/opencost/.github/workflows/build-and-publish-develop.yml@refs/heads/develop` |
| `ghcr.io/opencost/opencost-ui`, releases | `https://github.com/opencost/opencost-ui/.github/workflows/build-and-publish-release.yml@refs/tags/v<version>` (see [UI image](#ui-image)) |
| `ghcr.io/opencost/opencost-ui`, `main` builds | `https://github.com/opencost/opencost-ui/.github/workflows/build-and-publish-develop.yml@refs/heads/main` |
| `oci://ghcr.io/opencost/charts/opencost` | `https://github.com/opencost/opencost-helm-chart/.github/workflows/publish.yml@refs/heads/main` |

## Exporter image

Exporter release images are signed from 1.120.4 onward. Earlier releases may not be signed.

Verify a release:

```bash
cosign verify ghcr.io/opencost/opencost:1.121.5 \
  --certificate-identity https://github.com/opencost/opencost/.github/workflows/build-and-publish-release.yml@refs/tags/v1.121.5 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

To accept any release, match the identity with a regular expression:

```bash
cosign verify ghcr.io/opencost/opencost:1.121.5 \
  --certificate-identity-regexp '^https://github\.com/opencost/opencost/\.github/workflows/build-and-publish-release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

A tag can be moved to another image, but a digest cannot. Verify the digest that you deploy, for example `ghcr.io/opencost/opencost@sha256:<digest>`. The Helm chart's default `opencost.exporter.image.tag` already includes the digest.

Images built from the `develop` branch, such as `develop-latest`, are signed by the `build-and-publish-develop.yml` workflow:

```bash
cosign verify ghcr.io/opencost/opencost:develop-latest \
  --certificate-identity https://github.com/opencost/opencost/.github/workflows/build-and-publish-develop.yml@refs/heads/develop \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

## UI image

UI images built from the `main` branch, such as `develop-latest`, are signed:

```bash
cosign verify ghcr.io/opencost/opencost-ui:develop-latest \
  --certificate-identity https://github.com/opencost/opencost-ui/.github/workflows/build-and-publish-develop.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

UI release images up to and including 1.121.5 are not signed. Later UI releases are signed by the UI release workflow. To verify one, replace `<version>` with the release:

<!-- TODO(maintainer): confirm this identity against the first signed UI release, and state the first signed version. -->

```bash
cosign verify ghcr.io/opencost/opencost-ui:<version> \
  --certificate-identity https://github.com/opencost/opencost-ui/.github/workflows/build-and-publish-release.yml@refs/tags/v<version> \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

## Helm chart

The chart published to `oci://ghcr.io/opencost/charts/opencost` is signed. cosign takes the reference without the `oci://` prefix:

```bash
cosign verify ghcr.io/opencost/charts/opencost:2.5.36 \
  --certificate-identity https://github.com/opencost/opencost-helm-chart/.github/workflows/publish.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

Then install that version from the same registry, as shown in [Managing with Helm](helm.md):

```bash
helm install opencost oci://ghcr.io/opencost/charts/opencost --version 2.5.36 \
  --namespace opencost --create-namespace -f values.yaml
```

The classic chart repository, `https://opencost.github.io/opencost-helm-chart`, does not publish Helm provenance (`.prov`) files yet. This is tracked in [opencost-helm-chart#412](https://github.com/opencost/opencost-helm-chart/issues/412). Until then, install from the OCI registry to verify the chart.

## Verifying at admission with Kyverno

An admission policy can check the signature of every OpenCost image before a Pod starts. This example is a Kyverno `ImageValidatingPolicy`, which needs Kyverno 1.17 or later. It allows only exporter images signed by an OpenCost release workflow:

```yaml
apiVersion: policies.kyverno.io/v1
kind: ImageValidatingPolicy
metadata:
  name: verify-opencost-images
spec:
  validationActions:
    - Deny
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]
  matchImageReferences:
    - glob: "ghcr.io/opencost/opencost:*"
    - glob: "ghcr.io/opencost/opencost@*"
  attestors:
    - name: opencost
      cosign:
        keyless:
          identities:
            - issuer: https://token.actions.githubusercontent.com
              subjectRegExp: '^https://github\.com/opencost/opencost/\.github/workflows/build-and-publish-release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$'
        ctlog:
          url: https://rekor.sigstore.dev
  validations:
    - expression: >-
        images.containers.map(image, verifyImageSignatures(image, [attestors.opencost])).all(e, e > 0)
      message: The OpenCost image must be signed by an OpenCost release workflow.
```

Test the policy with `validationActions: [Audit]` before you change it to `Deny`.

The policy checks only images that match `matchImageReferences`, so the UI image is not checked. To check signed UI releases too, add a second policy with the globs `ghcr.io/opencost/opencost-ui:*` and `ghcr.io/opencost/opencost-ui@*`, and the UI release identity from [Signer identities](#signer-identities). Do this only once you run a signed UI release.

Kyverno reads the signatures from the image registry, so it must be able to reach `ghcr.io`, or the registry that you copy the images and their signatures to.
