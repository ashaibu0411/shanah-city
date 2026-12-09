-- Keep the existing Covenant Partners welcome post in the private community.
-- Does not create another post, send a notification, or change contributions.
UPDATE "CommunityPost"
SET
  "author" = 'Shanah City · Covenant Partners',
  "authorId" = NULL,
  "type" = 'announcement',
  "targetGroupId" = 'group-covenant-partners',
  "targetGroupName" = 'Covenant Partners'
WHERE "content" = 'Welcome to Covenant Partners. This is a private place for encouragement, prayer, testimonies, and the vision of Shanah City. Contribution amounts and balances are never shared here.';

INSERT INTO "FinanceAuditEvent" (
  "id",
  "actorId",
  "actorName",
  "action",
  "entityType",
  "entityId",
  "summary",
  "before",
  "after",
  "createdAt"
)
SELECT
  'faudit-covenant-welcome-privacy',
  'system',
  'Shanah City',
  'covenant_community_privacy',
  'community_post',
  'cpost-mxfmus8s-x08sa6',
  'Restricted the Covenant Partners welcome post to the private community and removed personal authorship.',
  '{"author":"Shanah City","authorLinked":true}'::jsonb,
  '{"author":"Shanah City · Covenant Partners","authorLinked":false,"community":"group-covenant-partners"}'::jsonb,
  CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "CommunityPost" WHERE "id" = 'cpost-mxfmus8s-x08sa6'
)
AND NOT EXISTS (
  SELECT 1 FROM "FinanceAuditEvent" WHERE "id" = 'faudit-covenant-welcome-privacy'
);
