# Giving email reconciliation — Phase 2A (review-only giver matching)

Phase 1's January 1, 2027 Denver cutoff, provider/subject/authentication validation, scoped Outlook authorization and on-demand scan stay unchanged. Cash App live receipt verification remains pending; both provider formats are tested synthetically. No Phase 2B posting, approval, recurring job, message, mailbox write, donor profile creation, alias persistence, migration or contribution modification is included.

## Access and data

Matching requires existing Finance **read**, **reconcile_view** and **reconcile_preview** privileges. Reconciliation-only users may still scan eligible notices as before, but cannot receive directory or ledger information. Explicit denies continue to apply. Searches use the same authenticated same-origin POST endpoint; only the scan and search-giver actions exist. Searches require 3–80 characters and return at most eight matches, with masked contact hints. The server reads projected identity columns only, with bounded queries; it does not send full directory, giving history, amounts from the ledger, raw emails or credentials to the browser. Unavailable or incomplete matching data fails closed, preserving Phase 1 notices instead of guessing.

## Review workflow

- A single exact full-name member match can be marked likely; even that is not a verified identity and is never automatically selected. Multiple names, display aliases, name order/diacritics, incomplete names or a historical guest identity are manual review where appropriate. Known guest names never silently merge with app members. Unknown names may remain unmatched.
- Finance can search the existing member/guest directory by name, email or phone and select/clear a proposed identity for this screen only. No record is created; reload/rescan discards selections.
- A matching provider and transaction reference in the Finance contribution ledger, regardless of date or amount, blocks selection. A nearby amount/date/name or linked-member match is only a possible duplicate and requires independent verification. Separate reference numbers remain separate candidates. Older legacy giving records often have no provider reference, so no matching reference or nearby payment is not proof that a gift is new. Linked legacy rows are not double counted.
- All amounts, fees, funds, notice dates, settlement and actual gift ownership are independently verified by Finance. Only a separate authorized Phase 2B could persist selections or record confirmed gifts.

## Release gates

The Finance email suite covers Phase 1 parsing, matching, access, navigation, Finance workspace and statements. Isolated browser tests check authorization (including reconciliation-only and deny cases), masked search, selection/clear/reload, duplicate guard, no posting or real scan in sample mode, and visual checkpoints at 320px, 390px and desktop in light/dark themes. All existing required PR checks and visual review must pass before releasing. Real production smoke testing is on-demand and read-only.
