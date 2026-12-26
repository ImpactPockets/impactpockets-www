// Cloudflare samples this report-only policy to inventory client-side resources.
// It does not block execution. Keep the messages as evidence, while enforced
// CSP failures, application errors and unknown report-only policies still fail.
// https://developers.cloudflare.com/client-side-security/troubleshooting/
export function isCloudflareMonitoringNotice(message: string, reportOnlyPolicy: string) {
  const reportUri = /(?:^|;)\s*report-uri\s+(\S+)/i.exec(reportOnlyPolicy)?.[1];
  if (!reportUri) return false;
  try {
    const destination = new URL(reportUri);
    if (destination.protocol !== "https:" || destination.hostname !== "csp-reporting.cloudflare.com") return false;
  } catch {
    return false;
  }
  return /^\[Report Only\] Refused to (?:load|connect to|execute)\b/.test(message)
    && /Content Security Policy/.test(message)
    && /(?:^|;)\s*(?:script-src|connect-src)\s/.test(reportOnlyPolicy);
}
