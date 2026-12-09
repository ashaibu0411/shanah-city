"use client";

import { useEffect, useRef, useState } from "react";
import type { FinanceMemberMatch } from "@/lib/finance-team/member-search";

export type GuestDonorMatch = { donorName: string; donorEmail: string | null; donorPhone: string | null };

const SAMPLE_MEMBERS: FinanceMemberMatch[] = [
  { id: "sample-member", name: "Ada Mensah", firstName: "Ada", lastName: "Mensah", email: "ada@example.com", phone: "3035550100", avatarUrl: null },
  { id: "sample-jordan", name: "Jordan Cole", firstName: "Jordan", lastName: "Cole", email: "jordan@example.com", phone: null, avatarUrl: null },
];

export function FinanceMemberSearch({
  sample = false,
  label = "Find a member",
  selected,
  onSelect,
  onClear,
}: {
  sample?: boolean;
  label?: string;
  selected: FinanceMemberMatch | null;
  onSelect: (member: FinanceMemberMatch) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FinanceMemberMatch[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    if (selected) return;
    const q = query.trim();
    if (q.length < 1) {
      setResults([]);
      setHasMore(false);
      setStatus("idle");
      return;
    }
    if (sample) {
      const needle = q.toLowerCase();
      const digits = needle.replace(/\D/g, "");
      setResults(SAMPLE_MEMBERS.filter((member) => {
        const name = member.name.toLowerCase();
        const email = (member.email ?? "").toLowerCase();
        const phone = (member.phone ?? "").replace(/\D/g, "");
        const words = name.split(/\s+/);
        return name.startsWith(needle)
          || words.some((word) => word.startsWith(needle))
          || email.startsWith(needle)
          || (needle.length >= 3 && email.includes(needle))
          || (digits.length > 0 && phone.startsWith(digits));
      }));
      setHasMore(false);
      setStatus("ready");
      return;
    }
    const current = ++requestId.current;
    setStatus("loading");
    const handle = setTimeout(() => {
      void fetch(`/api/finance/team?view=members&q=${encodeURIComponent(q)}&offset=${offset}`, { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (current !== requestId.current) return;
          if (!response.ok) throw new Error(body.error || "Member search failed.");
          const next = (body.members ?? []) as FinanceMemberMatch[];
          setResults((currentResults) => offset > 0 ? [...currentResults, ...next] : next);
          setHasMore(Boolean(body.hasMore));
          setStatus("ready");
        })
        .catch((searchError: Error) => {
          if (current !== requestId.current) return;
          setStatus("error");
          setError(searchError.message);
        });
    }, 200);
    return () => clearTimeout(handle);
  }, [query, offset, sample, selected]);

  if (selected) {
    return (
      <div className="fin-member-card">
        <MemberFace member={selected} />
        <div>
          <strong>{selected.name || "Name unavailable"}</strong>
          <p className="fin-meta">{selected.email || "Email unavailable"}</p>
          <p className="fin-meta">{selected.phone || "Phone unavailable"}</p>
          <p className="fin-meta">From the member directory. This does not change their profile.</p>
        </div>
        <button type="button" className="fin-link" onClick={onClear}>Change member</button>
      </div>
    );
  }

  return (
    <div>
      <label>{label}
        <input value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} placeholder="First name, last name, email, or phone" autoComplete="off" aria-autocomplete="list" />
      </label>
      {status === "loading" ? <p className="fin-meta">Searching members</p> : null}
      {status === "error" ? <p className="fin-status">{error}</p> : null}
      {status === "ready" && results.length === 0 ? <p className="fin-meta">No matching members.</p> : null}
      <div className="fin-member-results" role="listbox" aria-label="Matching members">
        {results.map((member) => {
          const sharedName = results.filter((item) => item.name.toLowerCase() === member.name.toLowerCase()).length > 1;
          return (
            <button type="button" key={member.id} className="fin-row" onClick={() => onSelect(member)}>
              <MemberFace member={member} />
              <span className="fin-row-copy">
                <strong>{member.name || "Name unavailable"}</strong>
                <br />
                <span className="fin-meta">{member.email || "Email unavailable"}{sharedName ? ` · ${member.phone || "Phone unavailable"}` : ""}</span>
              </span>
            </button>
          );
        })}
      </div>
      {hasMore ? <button type="button" className="fin-secondary" onClick={() => setOffset((value) => value + 8)}>More members</button> : null}
    </div>
  );
}

export function FinanceGuestFields({
  sample = false,
  name,
  email,
  phone,
  onName,
  onEmail,
  onPhone,
  onUseMember,
}: {
  sample?: boolean;
  name: string;
  email: string;
  phone: string;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
  onPhone: (value: string) => void;
  onUseMember: (member: FinanceMemberMatch) => void;
}) {
  const [guests, setGuests] = useState<GuestDonorMatch[]>([]);
  const [members, setMembers] = useState<FinanceMemberMatch[]>([]);
  const requestId = useRef(0);
  const query = email.trim().length >= 2 ? email.trim() : name.trim();

  useEffect(() => {
    if (sample || query.length < 2) {
      setGuests([]);
      setMembers([]);
      return;
    }
    const current = ++requestId.current;
    const handle = setTimeout(() => {
      void Promise.all([
        fetch(`/api/finance/team?view=guests&q=${encodeURIComponent(query)}`, { cache: "no-store" }).then((response) => response.json()),
        fetch(`/api/finance/team?view=members&q=${encodeURIComponent(query)}`, { cache: "no-store" }).then((response) => response.json()),
      ]).then(([guestBody, memberBody]) => {
        if (current !== requestId.current) return;
        setGuests(guestBody.guests ?? []);
        setMembers(memberBody.members ?? []);
      }).catch(() => {
        if (current !== requestId.current) return;
        setGuests([]);
        setMembers([]);
      });
    }, 200);
    return () => clearTimeout(handle);
  }, [query, sample]);

  return (
    <>
      <label>Donor name<input value={name} onChange={(event) => onName(event.target.value)} autoComplete="off" /></label>
      <label>Email
        <input type="email" value={email} onChange={(event) => onEmail(event.target.value)} autoComplete="off" />
      </label>
      <label>Phone<input inputMode="tel" value={phone} onChange={(event) => onPhone(event.target.value)} autoComplete="off" /></label>
      {members.map((member) => (
        <button type="button" className="fin-row" key={member.id} onClick={() => onUseMember(member)}>
          <span className="fin-row-copy"><strong>{member.name}</strong><br /><span className="fin-meta">{member.email || "Email unavailable"}. This is a church member.</span></span>
        </button>
      ))}
      {guests.map((guest) => (
        <button type="button" className="fin-row" key={`${guest.donorEmail ?? ""}-${guest.donorName}`} onClick={() => { onName(guest.donorName); onEmail(guest.donorEmail ?? ""); onPhone(guest.donorPhone ?? ""); }}>
          <span className="fin-row-copy"><strong>{guest.donorName}</strong><br /><span className="fin-meta">{guest.donorEmail || "No email on the earlier gift"}</span></span>
        </button>
      ))}
    </>
  );
}

export function FinanceEmailSuggest({
  sample = false,
  email,
  onUseMember,
}: {
  sample?: boolean;
  email: string;
  onUseMember: (member: FinanceMemberMatch) => void;
}) {
  const [members, setMembers] = useState<FinanceMemberMatch[]>([]);
  const requestId = useRef(0);
  const query = email.trim();

  useEffect(() => {
    if (sample || query.length < 2) {
      setMembers([]);
      return;
    }
    const current = ++requestId.current;
    const handle = setTimeout(() => {
      void fetch(`/api/finance/team?view=members&q=${encodeURIComponent(query)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => {
          if (current !== requestId.current) return;
          setMembers((body.members ?? []) as FinanceMemberMatch[]);
        })
        .catch(() => {
          if (current !== requestId.current) return;
          setMembers([]);
        });
    }, 200);
    return () => clearTimeout(handle);
  }, [query, sample]);

  if (!members.length) return null;
  return (
    <div className="fin-member-results" role="listbox" aria-label="Matching member emails">
      {members.map((member) => (
        <button type="button" className="fin-row" key={member.id} onClick={() => onUseMember(member)}>
          <span className="fin-row-copy"><strong>{member.name || "Name unavailable"}</strong><br /><span className="fin-meta">{member.email || "Email unavailable"}</span></span>
        </button>
      ))}
    </div>
  );
}

export function MemberFace({ member }: { member: FinanceMemberMatch }) {
  if (member.avatarUrl && (member.avatarUrl.startsWith("/") || member.avatarUrl.startsWith("https://"))) return <img className="fin-avatar" src={member.avatarUrl} alt="" />;
  const letters = (member.name || "?").split(" ").slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
  return <span className="fin-avatar">{letters}</span>;
}
