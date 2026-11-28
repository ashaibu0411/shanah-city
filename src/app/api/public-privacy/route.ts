import { privacyPolicyMeta, privacyPolicySections } from "@/lib/privacy-policy";

export const dynamic = "force-static";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
}

export function GET() {
  const sections = privacyPolicySections.map(s => '<section id="' + escapeHtml(s.id) + '"><h2>' + escapeHtml(s.title) + '</h2>' + s.paragraphs.map(p => '<p>' + escapeHtml(p) + '</p>').join('') + (s.bullets ? '<ul>' + s.bullets.map(b => '<li>' + escapeHtml(b) + '</li>').join('') + '</ul>' : '') + '</section>').join('');
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy | Shanah City Church</title><link rel="canonical" href="https://shanahcity.org/privacy"><style>body{margin:0;background:#f8f5ef;color:#2d2418;font:16px/1.65 Inter,system-ui,sans-serif}header,main,footer{max-width:760px;margin:auto;padding:24px}h1{font-size:36px;line-height:1.2}h2{font-size:23px;line-height:1.3}section{margin:28px 0}a{color:#a94b30}nav a{margin-right:16px}li{margin:8px 0}</style></head><body><header><a href="https://shanahcity.org/">Shanah City Church</a><nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/sms-consent">SMS Consent</a></nav></header><main><article><h1>Privacy Policy</h1><p>Effective date: ' + escapeHtml(privacyPolicyMeta.effectiveDate) + '<br>Last updated: ' + escapeHtml(privacyPolicyMeta.lastUpdated) + '</p>' + sections + '</article></main><footer><a href="/sms-consent">SMS Consent</a> · <a href="/terms">Terms and Conditions</a></footer></body></html>';
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
