export default {
  site: "https://www.impactpockets.com",
  outputDirectory: "dist/client",
  sitemap: "sitemap.xml",

  liveUrl: "https://impactpockets-www-staging.biglane.workers.dev",

  dnsResolver: "https://cloudflare-dns.com/dns-query",

  maximumLiveRequests: 60,

  report: "artifacts/agent-readiness-report.json",

  checks: {
    robotsTxt: { status: "required" },
    sitemap: { status: "required" },
    linkHeaders: { status: "required" },
    dnsAid: {status: "required", domain: "impactpockets.com", names: ["_index._agents"], service: {target: "www.impactpockets.com", alpn: "h2", endpoint: "https://www.impactpockets.com/.well-known/ai-catalog.json"}},
    markdownNegotiation: {status: "required", paths: ["/", "/about-impact-pockets/", "/our-process/", "/our-services/", "/contact-us/"]},
    llmsTxt: { status: "required" },
    llmsFullTxt: { status: "optional" },

    aiBotRules: {
      status: "required"
    },
    contentSignals: {
      status: "required",
      expected: { search: "yes", "ai-train": "no" }
    },
    webBotAuth: {
      status: "not-applicable",
      reason: "The public site and its contact form send no signed bot requests."
    },

    apiCatalog: {status: "required"},
    oauthDiscovery: {
      status: "not-applicable",
      reason: "The site has no sign-in for agents and runs no OAuth server."
    },
    oauthProtectedResource: {
      status: "not-applicable",
      reason: "The site has no protected API."
    },
    authMd: {
      status: "not-applicable",
      reason: "Agents cannot register with this site."
    },
    mcpServerCard: {status: "required"},
    a2aAgentCard: {
      status: "not-applicable",
      reason: "The site runs no agent that other agents can call."
    },
    agentSkills: { status: "required" },
    webMcp: { status: "required" },
    ard: { status: "required" },
    personalAgentProtocol: {
      status: "not-applicable",
      reason: "The site does not take part in the Personal Agent Protocol."
    },

    x402: {
      status: "not-applicable",
      reason: "Nothing on the site is sold per request.",
      paths: []
    },
    mpp: {
      status: "not-applicable",
      reason: "The site takes no payments from agents."
    },
    ucp: {
      status: "not-applicable",
      reason: "The site has no checkout."
    },
    acp: {
      status: "not-applicable",
      reason: "The site has no checkout."
    }
  }
};
