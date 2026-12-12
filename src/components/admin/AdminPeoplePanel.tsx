"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminMemberDetail } from "@/components/admin/AdminMemberDetail";
import { campuses } from "@/lib/site";
import type { AdminPeopleEntry } from "@/lib/member-types";
import {
  groupPeopleByLetter,
  personInitials,
  personMatchesDirectoryFilters,
  personMatchesQuery,
  type PeopleDirectoryKind,
  type PeopleDirectoryStanding,
} from "@/lib/people-directory";

const KINDS: { id: PeopleDirectoryKind; label: string }[] = [
  { id: "all", label: "All people" },
  { id: "members", label: "Members" },
  { id: "leaders", label: "Leaders and pastors" },
  { id: "guests", label: "Guests" },
  { id: "visitors", label: "Visitors" },
];

const STANDINGS: { id: PeopleDirectoryStanding; label: string }[] = [
  { id: "any", label: "Any standing" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
  { id: "suspended", label: "Suspended" },
];

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[#10264a]/15 bg-white px-3 text-base text-[#10264a] outline-none focus-visible:ring-2 focus-visible:ring-[#c9a66b] dark:border-white/15 dark:bg-[#102033] dark:text-[#f8f4ea]";

function readKind(value: string | null): PeopleDirectoryKind {
  return KINDS.some((item) => item.id === value) ? (value as PeopleDirectoryKind) : "all";
}

function readStanding(value: string | null): PeopleDirectoryStanding {
  return STANDINGS.some((item) => item.id === value) ? (value as PeopleDirectoryStanding) : "any";
}

function PersonMark({ person }: { person: AdminPeopleEntry }) {
  const [failed, setFailed] = useState(false);
  if (person.hasPhoto && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/profile/avatar?userId=${encodeURIComponent(person.id)}`}
        alt=""
        className="h-9 w-9 shrink-0 rounded-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e7c98a] text-xs font-semibold text-[#10264a]">
      {personInitials(person.name)}
    </span>
  );
}

export function AdminPeoplePanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const listRef = useRef<HTMLDivElement>(null);
  const [people, setPeople] = useState<AdminPeopleEntry[]>([]);
  const [canViewGiving, setCanViewGiving] = useState(false);
  const [duplicateAccounts, setDuplicateAccounts] = useState<number | null>(null);
  const [pastorLine, setPastorLine] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState({
    name: "",
    email: "",
    phone: "",
    campusId: "colorado",
    participationType: "member",
    password: "",
  });

  const query = searchParams.get("q") ?? "";
  const kind = readKind(searchParams.get("kind"));
  const campusId = searchParams.get("campus") ?? "";
  const ministry = searchParams.get("ministry") ?? "";
  const standing = readStanding(searchParams.get("standing"));
  const selectedId = searchParams.get("person");

  function replaceParams(updates: Record<string, string | null>, restoreScroll = false) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const next = params.toString();
    router.replace(next ? `/admin/people?${next}` : "/admin/people", { scroll: false });
    if (restoreScroll) {
      const saved = window.sessionStorage.getItem("people-directory-scroll");
      const top = saved ? Number(saved) : 0;
      window.requestAnimationFrame(() => window.scrollTo(0, Number.isFinite(top) ? top : 0));
    }
  }

  useEffect(() => {
    let ignore = false;
    function loadDirectory() {
      window.sessionStorage.removeItem("people-directory-stale");
      fetch("/api/admin/people")
      .then((response) => response.json())
      .then((data) => {
        if (data.people) {
          setPeople(data.people);
          setCanViewGiving(Boolean(data.canViewGiving));
          setMessage(null);
        } else {
          setMessage(data.error ?? "Could not load people.");
        }
        setLoading(false);
      })
      .catch(() => {
        setMessage("Could not load people.");
        setLoading(false);
      });
    fetch("/api/admin/people/duplicates")
      .then((response) => response.json())
      .then((data) => {
        if (!Array.isArray(data.clusters)) return;
        const ids = new Set<string>();
        for (const cluster of data.clusters) {
          for (const member of cluster.members ?? []) ids.add(member.id);
        }
        setDuplicateAccounts(ids.size);
      })
      .catch(() => setDuplicateAccounts(null));
    fetch("/api/admin/pastoral-roles")
      .then((response) => response.json())
      .then((data) => {
        if (!Array.isArray(data.assignments)) return;
        const named = data.assignments
          .filter((item: { userName?: string | null; label?: string }) => item.userName && item.label)
          .map((item: { userName: string; label: string }) => `${item.label}: ${item.userName}`);
        setPastorLine(named.length ? named.join(". ") : null);
      })
      .catch(() => setPastorLine(null));
    }
    loadDirectory();
    function refreshIfStale() {
      if (ignore) return;
      if (window.sessionStorage.getItem("people-directory-stale") === "1") loadDirectory();
    }
    window.addEventListener("shanah-people-refresh", loadDirectory);
    window.addEventListener("focus", refreshIfStale);
    return () => {
      ignore = true;
      window.removeEventListener("shanah-people-refresh", loadDirectory);
      window.removeEventListener("focus", refreshIfStale);
    };
  }, []);

  const campusesInUse = useMemo(() => {
    const ids = [...new Set(people.map((person) => person.campusId))];
    return ids.map((id) => ({ id, name: campuses.find((campus) => campus.id === id)?.name ?? id }));
  }, [people]);

  const ministriesInUse = useMemo(() => {
    return [...new Set(people.flatMap((person) => person.groups.map((group) => group.name)))].sort((a, b) => a.localeCompare(b));
  }, [people]);

  const filtered = useMemo(() => {
    return people.filter(
      (person) =>
        personMatchesQuery(person, query) &&
        personMatchesDirectoryFilters(person, { kind, campusId, ministry, standing }),
    );
  }, [people, query, kind, campusId, ministry, standing]);

  const sections = useMemo(() => groupPeopleByLetter(filtered), [filtered]);
  const selected = people.find((person) => person.id === selectedId) ?? null;
  const directoryQuery = searchParams.toString();

  function openPerson(id: string) {
    window.sessionStorage.setItem("people-directory-scroll", String(window.scrollY));
    replaceParams({ person: id });
  }

  async function addPerson(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const response = await fetch("/api/admin/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_member", ...addForm }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error ?? "Could not add this person.");
      return;
    }
    setPeople((current) => [...current, data.person].sort((a, b) => a.name.localeCompare(b.name)));
    setAdding(false);
    setAddForm({ name: "", email: "", phone: "", campusId: "colorado", participationType: "member", password: "" });
    setMessage("Person added. No message was sent.");
    openPerson(data.person.id);
  }

  if (loading) {
    return <p className="text-sm text-[#10264a] dark:text-[#f8f4ea]">Loading the directory…</p>;
  }

  return (
    <div className="-mx-4 lg:mx-0">
      {message && (
        <p className="mx-4 mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 sm:mx-0" role="status">
          {message}
        </p>
      )}

      <header className="bg-[#10264a] px-4 py-3 text-[#f8f4ea] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-none">People</h1>
            <p className="mt-1 text-sm text-[#e7c98a]">
              {people.length} registered {people.length === 1 ? "person" : "people"}
              {filtered.length !== people.length ? `, ${filtered.length} shown` : ""}
            </p>
            {pastorLine ? <p className="mt-1 text-sm text-[#f8f4ea]/85">{pastorLine}</p> : null}
          </div>
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-full bg-[#c9a66b] px-4 text-sm font-semibold text-[#10264a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7c98a]"
            onClick={() => setAdding((current) => !current)}
          >
            Add person
          </button>
        </div>
      </header>

      {adding && (
        <form onSubmit={addPerson} className="grid gap-2 border-b border-[#10264a]/10 bg-[#f8f4ea] px-4 py-3 dark:border-white/10 dark:bg-[#102033] sm:rounded-b-2xl">
          <input className={fieldClass} aria-label="Name" placeholder="Name" value={addForm.name} onChange={(event) => setAddForm({ ...addForm, name: event.target.value })} required />
          <input className={fieldClass} aria-label="Email" type="email" placeholder="Email" value={addForm.email} onChange={(event) => setAddForm({ ...addForm, email: event.target.value })} required />
          <input className={fieldClass} aria-label="Phone" placeholder="Phone" value={addForm.phone} onChange={(event) => setAddForm({ ...addForm, phone: event.target.value })} />
          <input className={fieldClass} aria-label="Temporary password" type="password" placeholder="Temporary password" value={addForm.password} onChange={(event) => setAddForm({ ...addForm, password: event.target.value })} required />
          <div className="grid grid-cols-2 gap-2">
            <select className={fieldClass} aria-label="Campus" value={addForm.campusId} onChange={(event) => setAddForm({ ...addForm, campusId: event.target.value })}>
              {campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>{campus.name}</option>
              ))}
            </select>
            <select className={fieldClass} aria-label="Membership" value={addForm.participationType} onChange={(event) => setAddForm({ ...addForm, participationType: event.target.value })}>
              <option value="member">Member</option>
              <option value="guest">Guest</option>
              <option value="visitor">Visitor</option>
            </select>
          </div>
          <button type="submit" className="min-h-11 rounded-full bg-[#10264a] text-sm font-semibold text-[#f8f4ea] dark:bg-[#c9a66b] dark:text-[#10264a]">
            Save person
          </button>
        </form>
      )}

      <div className={selected ? "hidden lg:block" : ""}>
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 bg-[var(--color-bg,#f8f7f4)] px-4 py-2 dark:bg-[var(--color-bg)] lg:top-0 lg:px-0">
          <input
            value={query}
            onChange={(event) => replaceParams({ q: event.target.value || null })}
            placeholder="Search name, email, or phone"
            aria-label="Search people"
            className={fieldClass}
          />
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="toolbar" aria-label="Membership">
            {KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={kind === item.id}
                onClick={() => replaceParams({ kind: item.id === "all" ? null : item.id })}
                className={`min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a66b] ${
                  kind === item.id ? "bg-[#10264a] text-[#f8f4ea]" : "bg-[#f8f4ea] text-[#10264a] dark:bg-[#102033] dark:text-[#f8f4ea]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select className={fieldClass} aria-label="Campus" value={campusId} onChange={(event) => replaceParams({ campus: event.target.value || null })}>
              <option value="">All campuses</option>
              {campusesInUse.map((campus) => (
                <option key={campus.id} value={campus.id}>{campus.name}</option>
              ))}
            </select>
            <select className={fieldClass} aria-label="Ministry" value={ministry} onChange={(event) => replaceParams({ ministry: event.target.value || null })}>
              <option value="">All ministries</option>
              {ministriesInUse.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            <select className={fieldClass} aria-label="Account standing" value={standing} onChange={(event) => replaceParams({ standing: event.target.value === "any" ? null : event.target.value })}>
              {STANDINGS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </div>
        </div>

        <Link
          href={`/admin/people/duplicates${directoryQuery ? `?from=${encodeURIComponent(directoryQuery)}` : ""}`}
          className="mx-4 mt-2 flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-[#c9a66b]/70 bg-[#f8f4ea] px-3 py-2 text-[#10264a] dark:bg-[#102033] dark:text-[#f8f4ea] sm:mx-0"
        >
          <span>
            <span className="block text-sm font-semibold">Duplicate accounts</span>
            <span className="block text-sm text-[#10264a]/75 dark:text-[#f8f4ea]/75">
              {duplicateAccounts === null ? "Checking records…" : `${duplicateAccounts} potential duplicate ${duplicateAccounts === 1 ? "account" : "accounts"}`}
            </span>
          </span>
          <span className="text-sm font-semibold text-[#8a6a32]">Review</span>
        </Link>

        <div ref={listRef} className="mt-2">
          {sections.length === 0 ? (
            <p className="px-4 py-8 text-sm text-[#10264a]/70 dark:text-[#f8f4ea]/70">No people match this search.</p>
          ) : (
            sections.map(([letter, group]) => (
              <section key={letter} aria-label={letter}>
                <h2 className="bg-[#f8f7f4] px-4 py-1 text-sm font-semibold text-[#8a6a32] dark:bg-[var(--color-bg)]">{letter}</h2>
                <ul>
                  {group.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => openPerson(person.id)}
                        className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a66b] hover:bg-[#f8f4ea] dark:hover:bg-white/5"
                      >
                        <PersonMark person={person} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-semibold text-[#10264a] dark:text-[#f8f4ea]">{person.name}</span>
                          <span className="block truncate text-sm text-[#10264a]/70 dark:text-[#f8f4ea]/70">
                            {campuses.find((campus) => campus.id === person.campusId)?.city ?? person.campusId}
                            {person.pastoralRole ? " · Pastor" : person.role === "leader" ? " · Leader" : ""}
                            {(person.standing ?? "active") !== "active" ? ` · ${person.standing}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>

      {selected && (
        <div className="px-4 sm:px-0">
          <button
            type="button"
            onClick={() => replaceParams({ person: null }, true)}
            className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#10264a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c9a66b] dark:text-[#f8f4ea]"
          >
            <span aria-hidden>←</span> People
          </button>
          <AdminMemberDetail
            person={selected}
            canViewGiving={canViewGiving}
            onClose={() => replaceParams({ person: null }, true)}
            onUpdated={(updated) => setPeople((current) => current.map((person) => (person.id === updated.id ? updated : person)))}
          />
        </div>
      )}
    </div>
  );
}
