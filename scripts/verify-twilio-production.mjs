/**
 * Read-only production check. Prints a status report and never prints credentials.
 * Fails the production build when Twilio auth, the approved messaging service, or the sender is missing.
 */
const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
const token = process.env.TWILIO_AUTH_TOKEN ?? "";
const service = process.env.TWILIO_MESSAGING_SERVICE_SID ?? "";
const approved = "MGdcae9c9657d2a071da7e2443bee64719";
const expectedInbound = "https://shanahcity.org/api/twilio/inbound";
const expectedStatus = "https://shanahcity.org/api/twilio/status";

const report = {
  accountSidPresent: /^AC[0-9a-f]{32}$/i.test(sid),
  authTokenPresent: token.length >= 32,
  messagingServiceMatches: service === approved,
  webhookBaseIsProduction: process.env.TWILIO_WEBHOOK_BASE_URL === "https://shanahcity.org",
  sendingEnabled: process.env.SMS_SENDING_ENABLED === "true",
  pastorTestEnabled: process.env.SMS_PASTOR_TEST_SENDING === "true",
  financeSmsApproved: process.env.FINANCE_SMS_ACK_APPROVED === "true",
  whatsAppSenderPresent: Boolean(process.env.TWILIO_WHATSAPP_SENDER),
};

function finish(ok) {
  console.log(`TWILIO_VERIFY ${JSON.stringify(report)}`);
  process.exit(ok ? 0 : 1);
}

if (!report.accountSidPresent || !report.authTokenPresent || !report.messagingServiceMatches) finish(false);

const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;

async function get(url) {
  const response = await fetch(url, { headers: { Authorization: auth } });
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
}

const account = await get(`https://api.twilio.com/2010-04-01/Accounts/${sid}.json`);
report.authOk = account.status === 200 && account.json?.status === "active";
report.accountStatus = account.json?.status ?? null;

const svc = await get(`https://messaging.twilio.com/v1/Services/${approved}`);
report.serviceHttp = svc.status;
report.serviceName = svc.json?.friendly_name ?? null;
report.serviceSidMatches = svc.json?.sid === approved;
report.inboundUrl = svc.json?.inbound_request_url || "";
report.inboundMethod = svc.json?.inbound_method || "";
report.fallbackUrl = svc.json?.fallback_url || "";
report.statusCallback = svc.json?.status_callback || "";
report.statusCallbackMethod = svc.json?.status_callback_method || "";
report.inboundMatches = report.inboundUrl === expectedInbound && report.inboundMethod === "POST";
report.statusMatches = report.statusCallback === expectedStatus && (!report.statusCallbackMethod || report.statusCallbackMethod === "POST");

const numbers = await get(`https://messaging.twilio.com/v1/Services/${approved}/PhoneNumbers?PageSize=50`);
const list = Array.isArray(numbers.json?.phone_numbers) ? numbers.json.phone_numbers : [];
report.senderRegistered = list.some((item) => item.phone_number === "+16626868894");
report.senderCount = list.length;

const incoming = await get(`https://api.twilio.com/2010-04-01/Accounts/${sid}/IncomingPhoneNumbers.json?PhoneNumber=%2B16626868894`);
const phone = Array.isArray(incoming.json?.incoming_phone_numbers) ? incoming.json.incoming_phone_numbers[0] : null;
report.phoneFound = Boolean(phone);
report.phoneSmsUrl = phone?.sms_url || "";
report.phoneSmsMethod = phone?.sms_method || "";
report.phoneStatusCallback = phone?.status_callback || "";
report.phoneStatusMethod = phone?.status_callback_method || "";
report.phoneSmsMatches = report.phoneSmsUrl === expectedInbound && report.phoneSmsMethod === "POST";

const campaign = await get(`https://messaging.twilio.com/v1/Services/${approved}/Compliance/Usa2p`);
const campaigns = Array.isArray(campaign.json?.compliance) ? campaign.json.compliance : Array.isArray(campaign.json?.results) ? campaign.json.results : [];
report.campaignHttp = campaign.status;
report.campaignStatus = campaigns[0]?.campaign_status ?? campaigns[0]?.status ?? null;

finish(Boolean(report.authOk && report.serviceSidMatches && report.senderRegistered && report.webhookBaseIsProduction && report.sendingEnabled === false));
