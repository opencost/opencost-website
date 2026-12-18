import React from "react";
import FeatureCard from "./FeatureCard";

export default function Features() {
  return (
    <div className="px-10 pt-5">
      <div className="flex flex-col gap-y-6">
        <div className="text-4xl md:text-5xl font-semibold text-center flex items-center justify-center">
          Cost allocation, simple &amp; standard
        </div>
        <div className="text-lg text-center flex items-center justify-center font-anek mt-5 max-w-2xl mx-auto leading-relaxed">
          Split costs the way your organization works, then share them with
          each team or bill them back.
        </div>
        <div className="flex flex-wrap justify-center gap-y-6">
          <FeatureCard
            icon="cost-allocation"
            description="Real-time costs by namespace, workload, and pod, down to the container"
          />
          <FeatureCard
            description="Live prices from AWS, Azure, and GCP billing APIs, or your own prices for on-prem clusters"
            icon="asset-pricing"
          />
          <FeatureCard
            icon="custom"
            description="Every in-cluster resource priced: CPU, GPU, memory, load balancers, and persistent volumes"
          />
          <FeatureCard
            icon="out-of-cluster"
            description="Out-of-cluster costs, like object storage, databases, and other managed services"
          />
          <FeatureCard
            icon="export"
            description="Integrations with other open source tooling, such as easy pricing data exports to Prometheus"
          />
          <FeatureCard
            icon="open-source"
            description="Free and open source forever, built by the CNCF community"
          />
        </div>
      </div>
    </div>
  );
}
