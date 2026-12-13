"use client";

import { useEffect, useMemo, useState } from "react";
import { CertificatePdfViewer } from "@/components/certificates/CertificatePdfViewer";
import "./certificate-workspace.css";
import type { DirectoryHit } from "@/lib/certificates/directory";
import { modeLabel, paperLabel } from "@/lib/certificates/paper";
import { certificateReprintPath } from "@/lib/certificates/reprint";
import {
  CERTIFICATE_TYPES,
  SIGNATURE_ROLES,
  type BabyDedicationDraft,
  type CertificateWording,
  type SignatureRole,
} from "@/lib/certificates/types";
import { certificateFilename, defaultDraft } from "@/lib/certificates/wording";

type Section = "home" | "create" | "history" | "templates" | "print";
type HistoryRow = {
  id: string;
  reference: string;
  version: number;
  status: string;
  childName: string;
  dedicationDate: string;
  officiantName: string;
  paper: string;
  mode: string;
  templateVersion: number;
  issuedByName: string;
  issuedAt: string;
  notes?: string;
};

const ROLE_LABELS: Record<SignatureRole, string> = {
  senior_pastor: "Senior Pastor",
  officiant: "Officiating minister",
  father: "Father",
  mother: "Mother",
  guardian: "Parent or guardian",
  godparent: "Godparent",
};

const SECTIONS: { id: Section; label: string }[] = [
  { id: "home", label: "Baby Dedication" },
  { id: "create", label: "Create" },
  { id: "history", label: "History" },
  { id: "templates", label: "Templates" },
  { id: "print", label: "Print settings" },
];

export function CertificatesWorkspace({ sample = false }: { sample?: boolean }) {
  const [section, setSection] = useState<Section>("home");
  const [draft, setDraft] = useState<BabyDedicationDraft>(() => defaultDraft());
  const [hits, setHits] = useState<DirectoryHit[]>([]);
  const [query, setQuery] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [correctingId, setCorrectingId] = useState("");
  const [viewer, setViewer] = useState<{ title: string; url: string; filename: string } | null>(null);
  const [batch, setBatch] = useState([{ childName: "", fatherName: "", motherName: "", guardianName: "" }]);
  const endpoint = sample ? "/api/admin/certificates?sample=1" : "/api/admin/certificates";

  useEffect(() => {
    void fetch(endpoint, { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { template?: { wording?: CertificateWording }; profile?: BabyDedicationDraft["alignment"]; certificates?: HistoryRow[] }) => {
        setDraft((current) => ({
          ...current,
          wording: body.template?.wording ? { ...current.wording, ...body.template.wording } : current.wording,
          alignment: body.profile ? { ...current.alignment, ...body.profile } : current.alignment,
        }));
        if (body.certificates) setHistory(body.certificates);
      })
      .catch(() => setError("Certificate settings could not be loaded."));
  }, [endpoint]);

  useEffect(() => {
    if (query.trim().length < 1 || sample) {
      setHits([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "directory", query }),
      })
        .then((response) => response.json())
        .then((body: { hits?: DirectoryHit[] }) => setHits(body.hits ?? []));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [endpoint, query, sample]);

  const filename = useMemo(
    () => certificateFilename(draft.childName || "child", draft.dedicationDate),
    [draft.childName, draft.dedicationDate],
  );

  function patch(partial: Partial<BabyDedicationDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function batchChildren() {
    return batch
      .filter((child) => child.childName.trim())
      .map((child) => ({
        childName: child.childName,
        ...(child.fatherName.trim() ? { fatherName: child.fatherName } : {}),
        ...(child.motherName.trim() ? { motherName: child.motherName } : {}),
        ...(child.guardianName.trim() ? { guardianName: child.guardianName } : {}),
      }));
  }

  async function post(action: string, extra: Record<string, unknown>, asPdf = false) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, draft, ...extra }),
      });
      if (asPdf) {
        const type = response.headers.get("content-type") || "";
        if (!response.ok || !type.includes("pdf")) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || "The certificate could not be opened.");
        }
        const url = URL.createObjectURL(await response.blob());
        setViewer({ title: draft.childName || "Certificate", url, filename });
        return null;
      }
      const body = (await response.json().catch(() => ({}))) as { error?: string; certificate?: { reference?: string }; alignment?: BabyDedicationDraft["alignment"]; template?: { wording: CertificateWording } };
      if (!response.ok) throw new Error(body.error || "The certificate could not be saved.");
      return body;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The certificate could not be saved.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function refreshHistory(q = historyQuery) {
    const response = await fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}`, { cache: "no-store" });
    const body = (await response.json()) as { certificates?: HistoryRow[] };
    setHistory(body.certificates ?? []);
  }

  function useHit(hit: DirectoryHit) {
    if (hit.kind === "child") {
      patch({
        childName: hit.name,
        memberUserId: hit.memberUserId,
        familyMemberId: hit.familyMemberId,
        guardianName: draft.guardianName || hit.guardianName,
      });
    } else {
      patch({ memberUserId: hit.memberUserId, familyMemberId: null });
    }
    setHits([]);
    setQuery("");
    setMessage("The name can be edited for this certificate. The directory is not changed.");
  }

  return (
    <div className="cert-wrap">
      <div className="cert-bar">
        <div className="cert-tabs" role="tablist" aria-label="Certificates">
          {SECTIONS.map((item) => (
            <button key={item.id} type="button" aria-pressed={section === item.id} onClick={() => setSection(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {sample ? <p className="cert-note">Sample layout only. Preview does not create a certificate.</p> : null}
      {error ? <p className="cert-error" role="alert">{error}</p> : null}
      {message ? <p className="cert-note">{message}</p> : null}

      {section === "home" ? (
        <div className="cert-types">
          {CERTIFICATE_TYPES.map((type) => (
            <article key={type.key} className="cert-type">
              <h2 className="font-display text-xl">{type.label}</h2>
              <p className="cert-muted">{type.ready ? "Ready to create, preview, and print." : "This certificate type is not open yet."}</p>
              {type.ready ? (
                <button type="button" className="cert-primary" onClick={() => setSection("create")}>Create Baby Dedication</button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {section === "create" ? (
        <form className="cert-panel" onSubmit={(event) => event.preventDefault()}>
          <label>Find a member or child
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type a name" autoComplete="off" />
          </label>
          {hits.length ? (
            <div className="cert-hits">
              {hits.map((hit) => (
                <button key={`${hit.kind}-${hit.id}`} type="button" className="cert-hit" onClick={() => useHit(hit)}>
                  <strong>{hit.name}</strong>
                  <span className="cert-muted">{hit.kind === "child" ? `Child in ${hit.household}` : "Member"}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="cert-grid two">
            <label>Child’s name
              <input value={draft.childName} onChange={(event) => patch({ childName: event.target.value })} required />
            </label>
            <label>Dedication date
              <input type="date" value={draft.dedicationDate} onChange={(event) => patch({ dedicationDate: event.target.value })} required />
            </label>
            <label>Father
              <input value={draft.fatherName} onChange={(event) => patch({ fatherName: event.target.value })} />
            </label>
            <label>Mother
              <input value={draft.motherName} onChange={(event) => patch({ motherName: event.target.value })} />
            </label>
            <label>Parent or guardian
              <input value={draft.guardianName} onChange={(event) => patch({ guardianName: event.target.value })} />
            </label>
            <label>Godparents
              <input value={draft.godparentNames} onChange={(event) => patch({ godparentNames: event.target.value })} />
            </label>
            <label>Officiating minister
              <input value={draft.officiantName} onChange={(event) => patch({ officiantName: event.target.value })} />
            </label>
            <label>Minister title
              <input value={draft.officiantTitle} onChange={(event) => patch({ officiantTitle: event.target.value })} />
            </label>
          </div>
          <fieldset className="cert-panel">
            <legend>Signature lines</legend>
            {SIGNATURE_ROLES.map((role) => (
              <label key={role} className="cert-check">
                <input
                  type="checkbox"
                  checked={draft.signatures.includes(role)}
                  onChange={(event) => {
                    const signatures = event.target.checked
                      ? [...draft.signatures, role]
                      : draft.signatures.filter((item) => item !== role);
                    patch({ signatures });
                  }}
                />
                {ROLE_LABELS[role]}
              </label>
            ))}
          </fieldset>
          <label>Private notes
            <textarea value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} />
          </label>
          <p className="cert-muted">Notes stay in the private history. They are not printed, emailed, or texted.</p>
          <div className="cert-grid two">
            <label>Paper
              <select value={draft.paper} onChange={(event) => patch({ paper: event.target.value as BabyDedicationDraft["paper"] })}>
                <option value="letter">{paperLabel("letter")}</option>
                <option value="a4">{paperLabel("a4")}</option>
                <option value="tenByEight">{paperLabel("tenByEight")}</option>
              </select>
            </label>
            <label>Print mode
              <select value={draft.mode} onChange={(event) => patch({ mode: event.target.value as BabyDedicationDraft["mode"] })}>
                <option value="complete">{modeLabel("complete")}</option>
                <option value="preprinted">{modeLabel("preprinted")}</option>
              </select>
            </label>
          </div>
          <div className="cert-actions">
            <button type="button" className="cert-secondary" disabled={busy} onClick={() => void post("preview", {}, true)}>Preview</button>
            {sample ? null : (
              <button
                type="button"
                className="cert-primary"
                disabled={busy}
                onClick={() => void post(correctingId ? "correct" : "issue", {
                  idempotencyKey: crypto.randomUUID(),
                  certificateId: correctingId,
                  reason,
                }).then(async (body) => {
                  if (!body?.certificate) return;
                  setMessage(`Issued ${body.certificate.reference}. The original stays in history when this is a correction.`);
                  setCorrectingId("");
                  setReason("");
                  await refreshHistory();
                  setSection("history");
                })}
              >
                {correctingId ? "Issue correction" : "Issue certificate"}
              </button>
            )}
          </div>
          {correctingId ? (
            <label>Reason for the correction
              <input value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
          ) : null}

          <h3 className="font-display text-lg">One service, several children</h3>
          {batch.map((child, index) => (
            <div className="cert-grid two" key={index}>
              <label>Child
                <input value={child.childName} onChange={(event) => setBatch((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, childName: event.target.value } : row))} />
              </label>
              <label>Presented by
                <input value={child.guardianName} onChange={(event) => setBatch((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, guardianName: event.target.value } : row))} />
              </label>
            </div>
          ))}
          <div className="cert-actions">
            <button type="button" className="cert-secondary" onClick={() => setBatch((rows) => [...rows, { childName: "", fatherName: "", motherName: "", guardianName: "" }])}>Add a child</button>
            <button type="button" className="cert-secondary" disabled={busy} onClick={() => void post("preview-batch", { children: batchChildren() }, true)}>Preview all</button>
            {sample ? null : (
              <button
                type="button"
                className="cert-primary"
                disabled={busy}
                onClick={() => void post("batch", { idempotencyKey: crypto.randomUUID(), children: batchChildren() }).then(async (body) => {
                  const saved = body as { batchId?: string; certificates?: { reference: string }[] } | null;
                  if (!saved?.batchId) return;
                  setMessage(`Issued ${saved.certificates?.length ?? 0} certificates.`);
                  await refreshHistory();
                  setViewer({
                    title: "Service certificates",
                    url: `/api/admin/certificates/batch/${saved.batchId}/pdf`,
                    filename: "baby-dedication-service.pdf",
                  });
                })}
              >
                Issue each certificate
              </button>
            )}
          </div>
        </form>
      ) : null}

      {section === "history" ? (
        <div className="cert-panel">
          <label>Search history
            <input value={historyQuery} onChange={(event) => setHistoryQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void refreshHistory(); }} />
          </label>
          <button type="button" className="cert-secondary" onClick={() => void refreshHistory()}>Search</button>
          <div className="cert-list">
            {history.map((row) => (
              <article key={row.id} className="cert-row">
                <strong>{row.childName}</strong>
                <span className="cert-muted">{row.reference} · version {row.version} · {row.status}</span>
                <span className="cert-muted">{row.dedicationDate} · {row.officiantName} · {row.paper} · {row.mode}</span>
                <span className="cert-muted">Issued by {row.issuedByName} · template {row.templateVersion}</span>
                <div className="cert-actions">
                  <button type="button" className="cert-secondary" onClick={() => setViewer({ title: row.childName, url: certificateReprintPath(row.id, draft.alignment), filename: certificateFilename(row.childName, row.dedicationDate) })}>Reprint</button>
                  {row.mode === "complete" ? (
                    <button type="button" className="cert-secondary" onClick={() => setViewer({ title: row.childName, url: `/api/admin/certificates/${row.id}/pdf`, filename: certificateFilename(row.childName, row.dedicationDate) })}>Digital certificate</button>
                  ) : null}
                  {row.status === "issued" ? (
                    <button
                      type="button"
                      className="cert-secondary"
                      onClick={() => {
                        void fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}id=${encodeURIComponent(row.id)}`, { cache: "no-store" })
                          .then((response) => response.json())
                          .then((body: { certificate?: { snapshot?: BabyDedicationDraft } }) => {
                            if (body.certificate?.snapshot) setDraft(body.certificate.snapshot);
                            setCorrectingId(row.id);
                            setSection("create");
                            setMessage("Change the certificate, enter a reason, then issue the correction. The original reference is kept.");
                          });
                      }}
                    >
                      Correct
                    </button>
                  ) : null}
                  {row.status === "issued" ? (
                    <button type="button" className="cert-secondary" onClick={() => void post("void", { certificateId: row.id, reason }).then((body) => { if (body) void refreshHistory(); })}>Void</button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
          <label>Reason for voiding
            <input value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
        </div>
      ) : null}

      {section === "templates" ? (
        <form className="cert-panel" onSubmit={(event) => event.preventDefault()}>
          {([
            ["certifyLine", "Opening line"],
            ["presentation", "Presentation line"],
            ["commitment", "Commitment"],
            ["scripture", "Scripture"],
            ["scriptureRef", "Scripture reference"],
            ["footer", "Footer"],
            ["footerRef", "Footer reference"],
          ] as const).map(([key, label]) => (
            <label key={key}>{label}
              <textarea value={draft.wording[key]} onChange={(event) => patch({ wording: { ...draft.wording, [key]: event.target.value } })} />
            </label>
          ))}
          {sample ? null : (
            <button type="button" className="cert-primary" disabled={busy} onClick={() => void post("save-template", { wording: draft.wording }).then((body) => { if (body) setMessage("The Baby Dedication wording was saved for new certificates."); })}>Save wording</button>
          )}
        </form>
      ) : null}

      {section === "print" ? (
        <form className="cert-panel" onSubmit={(event) => event.preventDefault()}>
          <div className="cert-grid two">
            <label>Paper
              <select value={draft.paper} onChange={(event) => patch({ paper: event.target.value as BabyDedicationDraft["paper"] })}>
                <option value="letter">{paperLabel("letter")}</option>
                <option value="a4">{paperLabel("a4")}</option>
                <option value="tenByEight">{paperLabel("tenByEight")}</option>
              </select>
            </label>
            <label>Mode
              <select value={draft.mode} onChange={(event) => patch({ mode: event.target.value as BabyDedicationDraft["mode"] })}>
                <option value="complete">Plain cardstock, full certificate</option>
                <option value="preprinted">Preprinted decorative paper</option>
              </select>
            </label>
            {([
              ["offsetXMm", "Horizontal offset, mm"],
              ["offsetYMm", "Vertical offset, mm"],
              ["marginTopMm", "Top margin, mm"],
              ["marginBottomMm", "Bottom margin, mm"],
              ["marginLeftMm", "Left margin, mm"],
              ["marginRightMm", "Right margin, mm"],
              ["logoHeightMm", "Logo height, mm"],
              ["scale", "Overall content scale"],
            ] as const).map(([key, label]) => (
              <label key={key}>{label}
                <input
                  type="number"
                  step="0.1"
                  value={draft.alignment[key]}
                  onChange={(event) => patch({ alignment: { ...draft.alignment, [key]: Number(event.target.value) } })}
                />
              </label>
            ))}
          </div>
          <p className="cert-muted">Preprinted paper prints the logo, wording, scripture, and signature lines inside a centered area that is 80 percent of the page width and 70 percent of its height. Overall content scale sizes that whole area. Reprint builds this PDF from the saved certificate and keeps the same reference. Complete mode still prints the ivory ground, gold border, and corner marks. Calibration guides never appear on an issued certificate.</p>
          <div className="cert-actions">
            <button type="button" className="cert-secondary" disabled={busy} onClick={() => void post("calibration", {}, true)}>Calibration page</button>
            {sample ? null : (
              <button type="button" className="cert-primary" disabled={busy} onClick={() => void post("save-profile", {}).then((body) => { if (body) setMessage("This paper and mode now open with these print settings."); })}>Save print profile</button>
            )}
          </div>
        </form>
      ) : null}

      {viewer ? (
        <CertificatePdfViewer title={viewer.title} url={viewer.url} filename={viewer.filename} onClose={() => setViewer(null)} />
      ) : null}
    </div>
  );
}
