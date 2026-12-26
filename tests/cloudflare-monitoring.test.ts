import { describe, expect, it } from "vitest";
import { isCloudflareMonitoringNotice } from "./cloudflare-monitoring";

const policy = "script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; report-uri https://csp-reporting.cloudflare.com/cdn-cgi/script_monitor/report";
const notice = "[Report Only] Refused to load https://example.com/app.js because it does not appear in the script-src directive of the Content Security Policy.";

describe("Cloudflare monitoring console classification", () => {
  it("identifies sampled report-only inventory notices with their response policy", () => {
    expect(isCloudflareMonitoringNotice(notice, policy)).toBe(true);
  });
  it("keeps enforced CSP failures blocking", () => {
    expect(isCloudflareMonitoringNotice(notice.replace("[Report Only] ", ""), policy)).toBe(false);
  });
  it("keeps application errors and network failures blocking", () => {
    for (const message of ["TypeError: undefined is not a function", "Failed to load resource: Error resolving csp-reporting.cloudflare.com"]) {
      expect(isCloudflareMonitoringNotice(message, policy)).toBe(false);
    }
  });
  it("does not exempt unverified or unrelated report-only policies", () => {
    for (const header of ["", policy.replace("csp-reporting.cloudflare.com", "example.com"), policy.replace("https:", "http:"), policy.replace("cloudflare.com/", "cloudflare.com.example.com/")]) {
      expect(isCloudflareMonitoringNotice(notice, header)).toBe(false);
    }
  });
});
