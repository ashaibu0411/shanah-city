# Community V8 QA dry-run

Read-only check against production Neon (`shanah-city-db`, project `red-surf-98807264`). No rows were updated or deleted.

| Check | Result |
| --- | --- |
| Community posts | 29 |
| Confirmed synthetic posts | 10, all by display name QA Member A, dated around 2026-11-14 |
| Genuine posts left in place | 19 |
| Synthetic comments on those posts | 4 |
| Active synthetic stories | 0 |
| Accounts using `@shanah-city-qa.invalid` | 8, named QA Member A or QA Member B |

Confirmed posts match the premium fixture: synthetic copy, `qa-v5-synthetic` media, or both, plus the QA Member display name. Author ids recorded in the dry-run were `user-1794621435565`, `user-1794620940644`, `user-1794620313362`, and `user-1794619985748`.

The member feed now hides those confirmed records for every viewer, including admins browsing Community. The database rows remain until an owner-approved cleanup. Production rejects new posts from `@shanah-city-qa.invalid`. Local and preview environments can still use that domain for isolated tests.
