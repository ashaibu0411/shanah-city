import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schema = readFileSync("prisma/schema.prisma", "utf8");
const contactPage = readFileSync("src/app/church-site/contact/page.tsx", "utf8");
const api = readFileSync("src/app/api/website-inquiries/route.ts", "utf8");
const adminApi = readFileSync("src/app/api/admin/website-inquiries/route.ts", "utf8");
const form = readFileSync("src/components/church-site/WebsiteContactForm.tsx", "utf8");
const server = readFileSync("src/lib/website-inquiry-server.ts", "utf8");
const email = readFileSync("src/lib/email-server.ts", "utf8");

assert.match(schema, /model WebsiteInquiry/);
assert.match(contactPage, /WebsiteContactForm/);
assert.match(form, /fullName/);
assert.match(form, /organization/);
assert.match(form, /inquiry category/i);
assert.match(form, /website/);
assert.match(api, /enforceRateLimit/);
assert.match(api, /body\.website/);
assert.match(api, /submitWebsiteInquiry/);
assert.match(adminApi, /canManageAsAdmin/);
assert.match(server, /recordPushInboxItem/);
assert.match(server, /adminEmailStatus/);
assert.match(email, /sendWebsiteInquiryAdminEmail/);
assert.match(server, /site\.email/);

console.log("website inquiries guards OK");