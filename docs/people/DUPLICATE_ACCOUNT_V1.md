# People Directory — duplicate account detection (v1)

## Scope

- **Detection:** shared phone, similar email local-part, similar name on the same campus.
- **Admin UI:** `/admin/people/duplicates` (Admin Group only). Preview merge, confirm merge, or dismiss a pair.
- **Audit:** `UserMergeAudit` stores survivor id, absorbed id, email/name snapshot, and reassignment summary.
- **Privacy:** No passwords or tokens in audit JSON; merges invalidate absorbed sessions.

## CLI audit (read-only)

```powershell
npx tsx scripts/person-duplicate-audit.ts > duplicate-audit.json
```

## Merge safeguards

- Absorbed account is deleted after FK reassignment; survivor keeps login email.
- Blocked when **both** accounts have `stripeCustomerId` (finance must reconcile first).
- Group membership JSON arrays are merged without duplicate ids.

## Not in v1

- Automatic merges, bulk merge, or member self-service linking.
- Every Prisma `userId` table — extend `person-merge-reassign.ts` before high-risk pastoral data merges.

## Review before production merge policy

Owner should approve merge UX and audit retention in admin review before enabling wide pastoral use.