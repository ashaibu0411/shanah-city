# Finance Team Workspace migration checklist

This migration is additive. It has not been applied to the production database (`shanah-city-db`, `red-surf-98807264`). Do not apply it until the owner approves a production release.

## Before applying

- Take a Neon snapshot or branch backup of production.
- Apply first to an isolated copy or staging branch, never to production, and compare a known historical week.
- Confirm `GivingRecord` and `FinanceWeeklySheet` row counts are unchanged after the migration.
- Confirm a submitted weekly sheet for a week with no approved service count still appears in the finance report at the same total.
- Confirm a Stripe or Anedot gift uses the original amount as gross and `amount - effectiveAmount` as the refund.
- Confirm preview (`VERCEL_ENV=preview`) still rejects finance writes and exports.

## What the SQL does

`prisma/migrations/20261205160000_finance_team_workspace_v1/migration.sql` only adds nullable columns and new tables. It does not drop `GivingRecord` or `FinanceWeeklySheet`.

## Rollback

Run this only on the database where the migration was applied, and only if those new tables contain no records that must be kept:

```sql
DROP TABLE IF EXISTS "FinanceStatementIssue";
DROP TABLE IF EXISTS "FinanceExportLog";
DROP TABLE IF EXISTS "FinanceAuditEvent";
DROP TABLE IF EXISTS "FinanceAcknowledgment";
DROP TABLE IF EXISTS "FinanceAdjustment";
DROP TABLE IF EXISTS "FinanceContributionAllocation";
DROP TABLE IF EXISTS "FinanceContribution";
DROP TABLE IF EXISTS "FinanceServiceCount";
DROP TABLE IF EXISTS "FinanceSetting";
DROP TABLE IF EXISTS "FinanceFund";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "countedByUserId";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "countedByName";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "verifiedByUserId";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "verifiedByName";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "approvedAt";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "approvedBy";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "approvedByName";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "discrepancyNotes";
ALTER TABLE "FinanceWeeklySheet" DROP COLUMN IF EXISTS "reopenedAt";
ALTER TABLE "GivingRecord" DROP COLUMN IF EXISTS "amountCents";
```

Historical giving rows and weekly sheets remain after this rollback. Confirm the exact column names in the migration file before running it.

## Isolated branch check

On December 5, 2026 the additive migration was applied only to Neon branch `br-round-unit-au8k3b7r` (`finance-review-241-isolated`), a copy of the parent data. It is not the default branch and it is not production.

- Production branch does not contain migration `20261205160000_finance_team_workspace_v1`.
- The isolated branch applied that migration and no older pending migrations.
- Submitted week ending 2026-08-16: weekly sheet $650.00, finance report gross $650.00, refunds $0.00.
- Synthetic week ending 2099-06-07: sheet offering cash $1,000 and tithe check $100, approved Sunday count offering cash $800, named cash gift $500 linked to that count, and a $100 Stripe gift later reduced to $50. Report gross $1,200.00, named $500.00, refund $50.00. The $500 stayed inside the $800 count. The uncovered $200 cash and $100 check remained. The statement stayed a $500.00 draft.
- A read-only viewer was rejected when recording. A count draft reloaded at $25.00. The typed member name was replaced with the member record.
- Synthetic rows were removed after the run. The branch itself remains for inspection and can be deleted by the owner. Do not promote it to production.

## Not done

- Production migration: not applied.
- Production deploy: not requested and not performed.
