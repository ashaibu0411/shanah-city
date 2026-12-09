export type DirectoryPerson = {
  id: string;
  name: string;
  family: { id: string; name: string; relationship: string }[];
};

export type DirectoryHit = {
  kind: "member" | "child";
  id: string;
  name: string;
  memberUserId: string | null;
  familyMemberId: string | null;
  household: string;
  guardianName: string;
};

export function searchDirectory(people: DirectoryPerson[], query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const hits: DirectoryHit[] = [];
  for (const person of people) {
    if (person.name.toLowerCase().includes(needle)) {
      hits.push({
        kind: "member",
        id: person.id,
        name: person.name,
        memberUserId: person.id,
        familyMemberId: null,
        household: person.name,
        guardianName: "",
      });
    }
    const parents = person.family
      .filter((member) => member.relationship === "parent")
      .map((member) => member.name);
    for (const member of person.family) {
      if (member.relationship !== "child") continue;
      if (!member.name.toLowerCase().includes(needle)) continue;
      hits.push({
        kind: "child",
        id: member.id,
        name: member.name,
        memberUserId: person.id,
        familyMemberId: member.id,
        household: person.name,
        guardianName: [person.name, ...parents].filter(Boolean).join(", "),
      });
    }
  }
  return hits.slice(0, 20);
}
