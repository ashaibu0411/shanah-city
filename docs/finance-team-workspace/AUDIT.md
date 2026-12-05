# Finance system audit — workspace V1

This workspace extends the giving records and weekly sheets already in production. It does not replace them.

## Retained

- `GivingRecord` remains the member giving history, including Stripe and Anedot gifts. Historical rows are not rewritten or deleted.
- `FinanceWeeklySheet` remains the legacy week grid, still keyed by `weekEnding`. Existing totals and lines are not overwritten when a new service count is saved.
- `GivingHubPaymentMethod` and `GivingHubOffPlatformIntent` remain the member-reported Zelle and Cash App queue. Verification links an intent to one giving record.
- `GivingAnedotDonationLedger`, `GivingAnedotAdjustment`, and `GivingStripeMemberSyncReview` stay the processor books. Reports read their gross, fee, and refund amounts and do not enter those gifts again as manual cash.
- `DelegatedPermission` stores the new finance roles in the same table. The roles do not grant Admin Group access.
- `SmsContactState` and `SmsConsentEvent` still decide whether a text can be sent. Thank-you texts use the marketing consent check and stay off unless `SMS_SENDING_ENABLED` and `FINANCE_SMS_ACK_APPROVED` are both true.
- The admin weekly count screen and its `/api/admin/finance` route still work. The workspace adds a link to `/finance`.

## Extended

- `GivingRecord.amountCents` is an optional exact-cents column. Older rows keep their `amount` float. New finance writes store both, and reads prefer cents when the column is present.
- `FinanceWeeklySheet` gains optional counter, verifier, approval, and reopen fields. The unique week key is unchanged.
- New tables hold the contribution ledger, fund splits, adjustments, service counts, acknowledgments, audit events, export logs, statement drafts, extra funds, and settings.
- Fund labels now match the finance catalog while the stored keys (`tithe`, `offering`, `missions`, `building`, `special`, `covenant_seed`) stay the same. Thanksgiving Offering is a new key.

## Replaced

Nothing in the historical giving or weekly-sheet storage was replaced. The new income report is computed from verified ledger rows, approved counts, and processor records. A count is the income for that batch. Named gifts inside it are a classification, not a second deposit.

## Not a general ledger

The reports label themselves as contribution totals. Expense and accounting records are not part of this workspace, so the reports are not presented as financial statements.
