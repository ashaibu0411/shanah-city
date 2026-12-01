import {
  normalizeEmailLocalPart,
  normalizePersonName,
  normalizePhoneDigits,
  personNameTokens,
} from "@/lib/person-name-normalize";

export type PersonDuplicateCandidate = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  campusId: string;
  role?: string | null;
  createdAt: string;
};

export type DuplicateMatchReason =
  | "same_phone"
  | "similar_name_same_campus"
  | "similar_email_local";

export type DuplicateCluster = {
  key: string;
  reasons: DuplicateMatchReason[];
  confidence: "high" | "medium";
  members: PersonDuplicateCandidate[];
};

function pairKey(a: string, b: string) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function nameSimilarity(a: string, b: string): number {
  const tokensA = new Set(personNameTokens(a));
  const tokensB = new Set(personNameTokens(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return overlap / union;
}

function toCandidate(user: {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  campusId: string;
  role?: string | null;
  createdAt: Date | string;
}): PersonDuplicateCandidate {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    campusId: user.campusId,
    role: user.role,
    createdAt: typeof user.createdAt === "string" ? user.createdAt : user.createdAt.toISOString(),
  };
}

/** Union-find clusters from pairwise duplicate signals. */
export function findDuplicateClusters(
  users: PersonDuplicateCandidate[],
  dismissedPairs: Set<string> = new Set(),
): DuplicateCluster[] {
  const byId = new Map(users.map((user) => [user.id, user]));
  const parent = new Map<string, string>();
  const reasonsByPair = new Map<string, Set<DuplicateMatchReason>>();

  function find(id: string): string {
    const current = parent.get(id) ?? id;
    if (current === id) return id;
    const root = find(current);
    parent.set(id, root);
    return root;
  }

  function union(a: string, b: string, reason: DuplicateMatchReason) {
    if (a === b) return;
    const key = pairKey(a, b);
    if (dismissedPairs.has(key)) return;
    const reasons = reasonsByPair.get(key) ?? new Set<DuplicateMatchReason>();
    reasons.add(reason);
    reasonsByPair.set(key, reasons);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }

  const phoneBuckets = new Map<string, string[]>();
  for (const user of users) {
    const phone = normalizePhoneDigits(user.phone);
    if (phone) {
      const bucket = phoneBuckets.get(phone) ?? [];
      bucket.push(user.id);
      phoneBuckets.set(phone, bucket);
    }
  }
  for (const ids of phoneBuckets.values()) {
    if (ids.length < 2) continue;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        union(ids[i], ids[j], "same_phone");
      }
    }
  }

  const emailLocalBuckets = new Map<string, string[]>();
  for (const user of users) {
    const local = normalizeEmailLocalPart(user.email);
    const bucket = emailLocalBuckets.get(local) ?? [];
    bucket.push(user.id);
    emailLocalBuckets.set(local, bucket);
  }
  for (const ids of emailLocalBuckets.values()) {
    if (ids.length < 2) continue;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = byId.get(ids[i])!;
        const b = byId.get(ids[j])!;
        if (a.email.toLowerCase() === b.email.toLowerCase()) continue;
        union(ids[i], ids[j], "similar_email_local");
      }
    }
  }

  for (let i = 0; i < users.length; i += 1) {
    for (let j = i + 1; j < users.length; j += 1) {
      const a = users[i];
      const b = users[j];
      if (a.campusId !== b.campusId) continue;
      const similarity = nameSimilarity(a.name, b.name);
      const normalizedA = normalizePersonName(a.name);
      const normalizedB = normalizePersonName(b.name);
      if (similarity >= 0.66 || (normalizedA.length > 3 && normalizedA === normalizedB)) {
        union(a.id, b.id, "similar_name_same_campus");
      }
    }
  }

  const clusters = new Map<string, Set<string>>();
  for (const user of users) {
    const root = find(user.id);
    const bucket = clusters.get(root) ?? new Set<string>();
    bucket.add(user.id);
    clusters.set(root, bucket);
  }

  const output: DuplicateCluster[] = [];
  for (const memberIds of clusters.values()) {
    if (memberIds.size < 2) continue;
    const members = [...memberIds]
      .map((id) => byId.get(id))
      .filter((member): member is PersonDuplicateCandidate => Boolean(member))
      .sort((left, right) => left.name.localeCompare(right.name));

    const pairReasons = new Set<DuplicateMatchReason>();
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        const key = pairKey(members[i].id, members[j].id);
        const reasons = reasonsByPair.get(key);
        if (reasons) reasons.forEach((reason) => pairReasons.add(reason));
      }
    }

    const confidence: DuplicateCluster["confidence"] = pairReasons.has("same_phone")
      ? "high"
      : "medium";

    output.push({
      key: members.map((member) => member.id).sort().join("|"),
      reasons: [...pairReasons],
      confidence,
      members,
    });
  }

  return output.sort(
    (left, right) =>
      (right.confidence === "high" ? 1 : 0) - (left.confidence === "high" ? 1 : 0) ||
      right.members.length - left.members.length,
  );
}

export function mapUsersToDuplicateCandidates(
  users: Array<{
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    campusId: string;
    role?: string | null;
    createdAt: Date | string;
  }>,
): PersonDuplicateCandidate[] {
  return users.map(toCandidate);
}