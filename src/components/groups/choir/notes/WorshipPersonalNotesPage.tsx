"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import "./worship-notes.css";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";

type Note = {
  id: string; title: string; content: string; category: string; contextType: string; contextId: string | null;
  archivedAt: string | null; pinnedAt: string | null; favorite: boolean; attachmentIds: string[];
  sharedWith: string[]; createdAt: string; updatedAt: string;
};
type SharedNote = Note & { ownerId: string };
type Audience = "worship-team" | "worship-leaders";
type Draft = { note: Note; baseVersion: string | null; revision: number };
const categories = [["general", "General notes"], ["song", "Song & arrangement"], ["rehearsal", "Rehearsal"], ["service", "Service preparation"], ["academy", "Academy & teaching"], ["journal", "Spiritual journal"], ["practice", "Practice checklist"]];

function plainContent(value: string) {
  if (!/<[a-z][\s\S]*>/i.test(value)) return value;
  const parsed = new DOMParser().parseFromString(value, "text/html");
  return parsed.body.textContent ?? "";
}

function inlineMarkdown(text: string, keyPrefix: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={key}>{part.slice(1, -1)}</code>;
    return part;
  });
}

function MarkdownPreview({ value }: { value: string }) {
  const lines = value.split(/\r?\n/);
  return <div className="worship-notes-preview">{lines.map((line, index) => {
    const key = `line-${index}`;
    if (/^###\s/.test(line)) return <h3 key={key}>{inlineMarkdown(line.slice(4), key)}</h3>;
    if (/^##\s/.test(line)) return <h2 key={key}>{inlineMarkdown(line.slice(3), key)}</h2>;
    if (/^#\s/.test(line)) return <h2 key={key}>{inlineMarkdown(line.slice(2), key)}</h2>;
    const check = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    if (check) return <p key={key} className="worship-notes-checkline"><input type="checkbox" checked={check[1].toLowerCase() === "x"} readOnly aria-label="Checklist item" />{inlineMarkdown(check[2], key)}</p>;
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) return <p key={key} className="worship-notes-bullet">• {inlineMarkdown(bullet[1], key)}</p>;
    return line ? <p key={key}>{inlineMarkdown(line, key)}</p> : <br key={key} />;
  })}</div>;
}

export function WorshipPersonalNotesPage({
  groupId, ownerId, initialContext,
}: { groupId: string; ownerId: string; initialContext?: Record<string, string | undefined> }) {
  const params = useSearchParams();
  const contextType = params.get("contextType") ?? initialContext?.contextType ?? "general";
  const contextId = params.get("contextId") ?? initialContext?.contextId ?? null;
  const contextTitle = params.get("title") ?? initialContext?.title ?? "";
  const [notes, setNotes] = useState<Note[]>([]);
  const [sharedNotes, setSharedNotes] = useState<SharedNote[]>([]);
  const [selected, setSelected] = useState<Note | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Saved");
  const [showArchived, setShowArchived] = useState(false);
  const [showShared, setShowShared] = useState(false);
  const [preview, setPreview] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Note | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const selectedRef = useRef<Note | null>(null);
  const contextOpened = useRef<string | null>(null);
  const loadRequest = useRef(0);
  const noteId = useRef<string | null>(null);
  const version = useRef<string | null>(null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const contextDraftKey = `shanah-worship-note-draft:${ownerId}:${contextType}:${contextId ?? "general"}`;
  const noteDraftKey = (id: string) => `shanah-worship-note-draft:${ownerId}:note:${id}`;

  const refresh = useCallback(async (q = "") => {
    const requestId = ++loadRequest.current;
    const own = await fetch(`/api/groups/choir/notes?q=${encodeURIComponent(q)}`, { cache: "no-store" });
    if (!own.ok) throw new Error("Could not load your private notes.");
    const ownData = await own.json();
    if (requestId !== loadRequest.current) return;
    setNotes(ownData.notes);
    const shared = await fetch(`/api/groups/choir/notes?sharedWithMe=1&q=${encodeURIComponent(q)}`, { cache: "no-store" });
    if (!shared.ok) throw new Error("Could not load notes shared with you.");
    const sharedData = await shared.json();
    if (requestId === loadRequest.current) setSharedNotes(sharedData.notes);
  }, []);

  useEffect(() => { void refresh().catch((cause) => setError(cause.message)); }, [refresh]);

  const enqueueSave = useCallback((snapshot: Note, editRevision: number) => {
    const run = queue.current.catch(() => undefined).then(async () => {
      const body: Record<string, unknown> = {
        id: noteId.current ?? snapshot.id,
        title: snapshot.title,
        content: snapshot.content,
        category: snapshot.category,
        contextType: snapshot.contextType,
        contextId: snapshot.contextId,
        attachmentIds: snapshot.attachmentIds,
      };
      if (noteId.current && version.current) body.expectedUpdatedAt = version.current;
      const response = await fetch("/api/groups/choir/notes", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409 && data.note) {
        setConflict(data.note);
        setStatus("Conflict");
        throw new Error("A newer note version exists. Your draft is saved on this device.");
      }
      if (!response.ok) throw new Error("Could not save your note.");
      const saved: Note = data.note;
      noteId.current = saved.id;
      version.current = saved.updatedAt;
      savedRevision.current = Math.max(savedRevision.current, editRevision);
      if (revision.current === editRevision) {
        selectedRef.current = saved;
        setSelected(saved);
        setStatus("Saved");
        setError("");
        localStorage.removeItem(contextDraftKey);
        localStorage.removeItem(noteDraftKey(saved.id));
      } else {
        const latest = selectedRef.current;
        if (latest) {
          const carry = { ...latest, id: saved.id, createdAt: saved.createdAt, updatedAt: saved.updatedAt };
          selectedRef.current = carry;
          setSelected(carry);
        }
        setStatus("Unsaved changes");
      }
      await refresh(query);
    });
    queue.current = run.then(() => undefined, () => undefined);
    return run;
  }, [contextDraftKey, query, refresh]);

  useEffect(() => {
    const note = selected;
    if (!note || readOnly || conflict || savedRevision.current >= revision.current) return;
    const editRevision = revision.current;
    const snapshot = { ...note };
    const draft: Draft = { note: snapshot, baseVersion: version.current, revision: editRevision };
    localStorage.setItem(note.id ? noteDraftKey(note.id) : contextDraftKey, JSON.stringify(draft));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setStatus("Saving");
      void enqueueSave(snapshot, editRevision).catch((cause) => {
        if (!(cause instanceof Error && cause.message.includes("newer note version"))) {
          setStatus("Not saved");
          setError(cause instanceof Error ? cause.message : "Could not save your note.");
        }
      });
    }, 550);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [selected, readOnly, conflict, contextDraftKey, enqueueSave]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (selected && !readOnly && status !== "Saved") { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [selected, readOnly, status]);

  const visible = useMemo(() => notes.filter((note) => showArchived ? Boolean(note.archivedAt) : !note.archivedAt), [notes, showArchived]);

  function open(note: Note, shared = false) {
    const value = shared ? note : { ...note, content: plainContent(note.content) };
    version.current = note.updatedAt;
    revision.current = 0;
    savedRevision.current = 0;
    const draft = !shared ? localStorage.getItem(noteDraftKey(note.id)) : null;
    let recovered = value;
    if (draft) {
      try {
        const savedDraft = JSON.parse(draft) as Draft;
        if (savedDraft.note && confirm("Recover the unsaved draft for this note?")) {
          recovered = { ...savedDraft.note, content: plainContent(savedDraft.note.content) };
          version.current = savedDraft.baseVersion;
          revision.current = savedDraft.revision;
          savedRevision.current = 0;
          setStatus("Unsaved changes");
        } else {
          localStorage.removeItem(noteDraftKey(note.id));
          version.current = note.updatedAt;
          revision.current = 0;
          savedRevision.current = 0;
          setStatus("Saved");
        }
      } catch { localStorage.removeItem(noteDraftKey(note.id)); }
    } else {
      version.current = note.updatedAt;
      revision.current = 0;
      savedRevision.current = 0;
      setStatus("Saved");
    }
    noteId.current = note.id;
    selectedRef.current = recovered;
    setReadOnly(shared);
    setConflict(null);
    setPreview(false);
    setSelected(recovered);
    setError("");
  }

  function create() {
    const draft = localStorage.getItem(contextDraftKey);
    if (draft && confirm("Recover your interrupted draft?")) {
      try {
        const recovered = JSON.parse(draft) as Draft;
        version.current = recovered.baseVersion;
        noteId.current = recovered.note.id || null;
        revision.current = recovered.revision;
        savedRevision.current = 0;
        selectedRef.current = recovered.note;
        setSelected(recovered.note);
        setStatus("Unsaved changes");
        return;
      } catch { localStorage.removeItem(contextDraftKey); }
    }
    const now = new Date().toISOString();
    const category = contextType === "song" ? "song" : contextType === "rehearsal" ? "rehearsal" : contextType === "academy" || contextType === "lesson" ? "academy" : contextType === "service" || contextType === "setlist" ? "service" : "general";
    const note: Note = { id: "", title: contextTitle, content: "", category, contextType, contextId, archivedAt: null, pinnedAt: null, favorite: false, attachmentIds: [], sharedWith: [], createdAt: now, updatedAt: now };
    noteId.current = null;
    version.current = null;
    revision.current = 1;
    savedRevision.current = 0;
    selectedRef.current = note;
    setSelected(note);
    setReadOnly(false);
    setStatus("Unsaved changes");
    setError("");
  }

  function update(patch: Partial<Note>) {
    if (!selected || readOnly) return;
    const next = { ...selected, ...patch };
    selectedRef.current = next;
    revision.current += 1;
    const draft: Draft = { note: next, baseVersion: version.current, revision: revision.current };
    localStorage.setItem(next.id ? noteDraftKey(next.id) : contextDraftKey, JSON.stringify(draft));
    setSelected(next);
    setStatus("Unsaved changes");
  }

  async function updateFlag(field: "favorite" | "pinned" | "archived", enabled: boolean) {
    if (!selected?.id || readOnly) return;
    if (timer.current) clearTimeout(timer.current);
    setStatus("Saving");
    try {
      await queue.current;
      const response = await fetch("/api/groups/choir/notes", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "metadata", id: selected.id, expectedUpdatedAt: version.current, [field]: enabled }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409 && data.note) { setConflict(data.note); setStatus("Conflict"); return; }
      if (!response.ok) throw new Error();
      version.current = data.note.updatedAt;
      const next = { ...selected, ...data.note, content: selected.content };
      selectedRef.current = next;
      setSelected(next);
      await refresh(query);
      setStatus("Saved");
      setError("");
    } catch { setStatus("Not saved"); setError("Could not update this note."); }
  }

  async function setAudience(audience: Audience, enabled: boolean) {
    if (!selected?.id || readOnly || status !== "Saved") return;
    const label = audience === "worship-team" ? "the Worship Team" : "Worship leaders";
    if (!confirm(enabled ? `Share this selected note with ${label}? Its contents and attached recordings will be visible to them.` : `Revoke ${label} access to this note and its recordings?`)) return;
    const response = await fetch("/api/groups/choir/notes", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected.id, action: "share", audience, enabled }),
    });
    if (!response.ok) { setError("Could not update sharing."); return; }
    const { note } = await response.json();
    const next = { ...selected, sharedWith: note.sharedWith, updatedAt: note.updatedAt };
    version.current = note.updatedAt;
    selectedRef.current = next;
    setSelected(next);
    setStatus("Saved");
  }

  async function deleteNote() {
    if (!selected?.id || readOnly || !confirm("Delete this note and its private recordings permanently?")) return;
    if (timer.current) clearTimeout(timer.current);
    if (savedRevision.current < revision.current) {
      try { await enqueueSave(selected, revision.current); }
      catch { setError("The note could not be saved before deletion. Retry after resolving the save issue."); return; }
    }
    const response = await fetch(`/api/groups/choir/notes?id=${encodeURIComponent(selected.id)}`, { method: "DELETE" });
    if (!response.ok) { setError("Could not delete this note."); return; }
    setSelected(null);
    selectedRef.current = null;
    noteId.current = null;
    localStorage.removeItem(noteDraftKey(selected.id));
    localStorage.removeItem(contextDraftKey);
    await refresh(query);
  }

  async function recordAudio() {
    if (!selected || readOnly) return;
    if (!noteId.current) {
      setError("Save the note before recording.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Audio recording is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      setRecording(true);
      setStatus("Recording");
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        if (!chunks.length) { setStatus("Saved"); return; }
        try {
          const form = new FormData();
          form.append("file", new File(chunks, "worship-note.webm", { type: recorder.mimeType || "audio/webm" }));
          form.append("noteId", noteId.current ?? "");
          form.append("expectedUpdatedAt", version.current ?? "");
          const response = await fetch("/api/groups/choir/notes", { method: "POST", body: form });
          const data = await response.json().catch(() => ({}));
          if (response.status === 409 && data.note) { setConflict(data.note); setStatus("Conflict"); throw new Error("The note changed in another session. The recording was not attached."); }
          if (!response.ok) throw new Error();
          const id = String(data.attachmentId ?? "");
          if (!id) throw new Error();
          version.current = data.note.updatedAt;
          const updated = { ...(selectedRef.current ?? selected), ...data.note, content: selectedRef.current?.content ?? selected.content };
          selectedRef.current = updated;
          setSelected(updated);
          setStatus("Saved");
          setError("");
          await refresh(query);
        } catch { setStatus("Not saved"); setError("Could not store this private recording."); }
      };
      recorder.start();
      window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 60_000);
      (window as any).__worshipNotesRecorder = recorder;
    } catch { setRecording(false); setStatus("Saved"); setError("Microphone access was not granted."); }
  }

  function insertMarkdown(kind: "bold" | "heading" | "bullet" | "checklist") {
    const field = document.querySelector<HTMLTextAreaElement>(".worship-notes-content-editor");
    if (!field || !selected || readOnly) return;
    const start = field.selectionStart, end = field.selectionEnd;
    const chosen = selected.content.slice(start, end) || (kind === "bold" ? "text" : "Item");
    const replacement = kind === "bold" ? `**${chosen}**` : kind === "heading" ? `## ${chosen}` : kind === "checklist" ? `- [ ] ${chosen}` : `- ${chosen}`;
    const nextText = selected.content.slice(0, start) + replacement + selected.content.slice(end);
    update({ content: nextText });
    requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + replacement.length, start + replacement.length); });
  }

  function resolveConflict(useLatest: boolean) {
    if (!conflict) return;
    if (useLatest) {
      version.current = conflict.updatedAt;
      noteId.current = conflict.id;
      revision.current += 1;
      savedRevision.current = revision.current;
      selectedRef.current = conflict;
      setSelected(conflict);
      localStorage.removeItem(noteDraftKey(conflict.id));
      setStatus("Saved");
    } else {
      version.current = conflict.updatedAt;
      noteId.current = conflict.id;
      revision.current += 1;
      savedRevision.current = revision.current - 1;
      setStatus("Unsaved changes");
    }
    setConflict(null);
    setError("");
  }

  useEffect(() => {
    const key = contextId ? `${contextType}:${contextId}` : null;
    if (!key || !notes.length || selected || contextOpened.current === key) return;
    contextOpened.current = key;
    const existing = notes.find((note) => note.contextType === contextType && note.contextId === contextId);
    if (existing) open(existing);
  }, [notes, contextId, contextType, selected]);

  return <WorshipStudioShell groupId={groupId} activeTab="more" title="My Worship Notes">
    <main className="worship-notes-page">
      {selected ? <section className="worship-notes-editor" aria-label="Note editor">
        <header className="worship-notes-editor-header">
          <button type="button" onClick={() => {
            if (recording) { setError("Stop the recording before leaving the editor."); return; }
            if (status !== "Saved" && !confirm("Your latest draft is saved on this device. Leave the editor?")) return;
            setSelected(null); selectedRef.current = null; setConflict(null); void refresh(query);
          }} aria-label="Back to notes list">Back</button>
          <span role="status" aria-live="polite">{status}</span>
          {!readOnly && <div className="worship-notes-editor-actions">
            <button type="button" onClick={() => void updateFlag("pinned", !selected.pinnedAt)} disabled={!selected.id || status === "Saving"} aria-label={selected.pinnedAt ? "Unpin note" : "Pin note"}>{selected.pinnedAt ? "Unpin" : "Pin"}</button>
            <button type="button" onClick={() => void updateFlag("favorite", !selected.favorite)} disabled={!selected.id || status === "Saving"} aria-label={selected.favorite ? "Remove favorite" : "Favorite note"}>{selected.favorite ? "Favorited" : "Favorite"}</button>
            <button type="button" onClick={() => void updateFlag("archived", !selected.archivedAt)} disabled={!selected.id || status === "Saving"}>{selected.archivedAt ? "Restore" : "Archive"}</button>
          </div>}
        </header>
        {conflict && <div className="worship-notes-conflict" role="alert"><p>This note was edited in another session. Your draft is still saved on this device.</p><button type="button" onClick={() => resolveConflict(true)}>Use latest version</button><button type="button" onClick={() => resolveConflict(false)}>Keep my draft and save over latest</button></div>}
        {readOnly && <p className="worship-notes-shared-label">Shared with you · Read only</p>}
        {!readOnly && <label className="worship-notes-category">Category<select value={selected.category} onChange={(event) => update({ category: event.target.value })}>{categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        <input className="worship-notes-title" value={selected.title} onChange={(event) => update({ title: event.target.value })} placeholder="Untitled note" aria-label="Note title" readOnly={readOnly} />
        {!readOnly && <div className="worship-notes-toolbar" aria-label="Text formatting">
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertMarkdown("bold")}>Bold</button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertMarkdown("heading")}>Heading</button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertMarkdown("bullet")}>Bullet</button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertMarkdown("checklist")}>Checklist</button>
          <button type="button" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
          <button type="button" onClick={() => recording ? (window as any).__worshipNotesRecorder?.stop() : void recordAudio()}>{recording ? "Stop recording" : "Record audio"}</button>
        </div>}
        {preview ? <MarkdownPreview value={selected.content} /> : <textarea className="worship-notes-content-editor" value={selected.content} onChange={(event) => update({ content: event.target.value })} placeholder="Write a reflection, rehearsal cue, or practice checklist…" aria-label="Note content" readOnly={readOnly} />}
        <p className="worship-notes-timestamps">Created {new Date(selected.createdAt).toLocaleString()} · Edited {new Date(selected.updatedAt).toLocaleString()}</p>
        {error && <p role="alert" className="worship-notes-error">{error}</p>}
        {selected.attachmentIds.map((id) => <audio key={id} controls preload="metadata" src={`/api/groups/choir/notes/audio?id=${encodeURIComponent(id)}&noteId=${encodeURIComponent(selected.id)}`} />)}
        {!readOnly && selected.id && status === "Saved" && <section className="worship-notes-sharing" aria-label="Sharing settings"><h2>Sharing</h2><p>Notes and recordings stay private unless you share this note.</p>
          <button type="button" onClick={() => void setAudience("worship-leaders", !selected.sharedWith.includes("worship-leaders"))}>{selected.sharedWith.includes("worship-leaders") ? "Revoke Worship leader access" : "Share this note with Worship leaders"}</button>
          <button type="button" onClick={() => void setAudience("worship-team", !selected.sharedWith.includes("worship-team"))}>{selected.sharedWith.includes("worship-team") ? "Revoke Worship Team access" : "Share this note with the Worship Team"}</button>
        </section>}
        {!readOnly && selected.id && <button type="button" className="worship-notes-delete" onClick={() => void deleteNote()}>Delete note</button>}
      </section> : <>
        <header className="worship-notes-list-header"><Link href={`/groups/${groupId}`}>← Worship Home</Link><h2>My Worship Notes</h2><button type="button" onClick={() => create()}>{contextId ? "New contextual note" : "New note"}</button></header>
        <div className="worship-notes-list-controls"><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); void refresh(event.target.value).catch((cause) => setError(cause.message)); }} placeholder="Search notes" aria-label="Search notes" />
          <button type="button" aria-pressed={showShared} onClick={() => setShowShared(!showShared)}>{showShared ? "My notes" : `Shared with me (${sharedNotes.length})`}</button>
          {!showShared && <button type="button" aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Active notes" : "Archived"}</button>}
        </div>
        {error && <p role="alert" className="worship-notes-error">{error}</p>}
        {showShared ? <ul className="worship-notes-list">{sharedNotes.map((note) => <li key={note.id}><button type="button" onClick={() => open(note, true)}><span>{note.title || "Untitled note"}</span><small>Shared note · {categories.find(([value]) => value === note.category)?.[1]}</small></button></li>)}</ul>
          : <ul className="worship-notes-list">{visible.map((note) => <li key={note.id}><button type="button" onClick={() => open(note)}><span>{note.pinnedAt ? "Pinned · " : ""}{note.favorite ? "Favorite · " : ""}{note.title || "Untitled note"}</span><small>{categories.find(([value]) => value === note.category)?.[1]} · Edited {new Date(note.updatedAt).toLocaleDateString()}</small></button></li>)}</ul>}
        {!showShared && <button type="button" className="worship-notes-create" onClick={() => create()}>{contextId ? "Create contextual note" : "Create a note"}</button>}
      </>}
    </main>
  </WorshipStudioShell>;
}
