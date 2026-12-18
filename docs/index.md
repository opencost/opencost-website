---
slug: /
---

# Overview

OpenCost shows what your Kubernetes workloads and cloud services cost, in real time. Split spend by cluster, namespace, team, or pod, then share it with each team (showback) or bill it back (chargeback). It's free, open source, and vendor-neutral.

## Get started in 3 steps

1. **[Install OpenCost](installation/install)** with Helm. It takes a few minutes, and you need Prometheus, which the guide walks you through.
2. **Pick your setup** for more accurate prices:
   * Running in AWS, Azure, GCP, or another cloud? [Connect your cloud bill](configuration/).
   * Running on your own hardware? See [on-premises setup](configuration/on-prem).
   * Not using Kubernetes? [Run OpenCost with Docker](installation/docker) for cloud costs only.
3. **Explore your costs** in the [UI](installation/ui), or pull them into your tools with the [API](integrations/api), [`kubectl cost`](integrations/kubectl-cost), or the [MCP server](integrations/mcp).

## Specification

The [OpenCost Specification](specification) defines how OpenCost measures and splits Kubernetes costs, so any tool can produce the same numbers.

## Using the UI

The [OpenCost UI](installation/ui) shows your Kubernetes costs and cloud costs side by side. Take the tour:

<iframe width="840" height="472" src="https://www.youtube.com/embed/lCP4Ci9Kcdg?si=RuDM3e0cKNFgWvpE" title="OpenCost UI Tour" frameborder="1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>

## Get help and stay in the loop

Questions? Ask in [#opencost](https://cloud-native.slack.com/archives/C03D56FPD4G) on [CNCF Slack](https://slack.cncf.io/). We're happy to help.

Join the [OpenCost Community](/community) and follow community events on our [calendar](https://calendar.google.com/calendar/u/0/embed?src=c_c0f7q56e5eeod3j89bb320fvjg@group.calendar.google.com&ctz=America/Los_Angeles).

For anything else, email opencost-kubecost@wwpdl.vnet.ibm.com.
