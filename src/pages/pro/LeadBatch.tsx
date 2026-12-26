import { useState, useEffect, useRef } from "react";
import { Camera, FileUp, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fields, readFile, fingerprint, type Lead } from "./readLeadFiles";
import "./leadBatch.css";

type Draft = { lead: Lead; selected: boolean };
type Entry = { id: string; payload: Lead };
const archive = () => (supabase as any).from("contractor_lead_archive");
const pageSize = 20;

export default function LeadBatch({
  en,
  close,
  open,
}: {
  en: boolean;
  close: () => void;
  open: (lead: Lead) => void;
}) {
  const t = (fr: string, eng: string) => (en ? eng : fr);
  const [items, set] = useState<Draft[]>([]);
  const [saved, show] = useState<Entry[]>([]);
  const [page, move] = useState(0);
  const [offset, browse] = useState(0);
  const [total, count] = useState(0);
  const [busy, progress] = useState("");
  const [notice, report] = useState("");
  const [issues, warn] = useState<string[]>([]);
  const [allowed, allow] = useState(false);
  const [failed, fail] = useState(false);
  const [revision, refresh] = useState(0);
  const current = useRef<AbortController>();
  const files = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const labels = en
    ? [
        "Name",
        "Phone",
        "Email",
        "City or postal code",
        "Service",
        "Project",
        "Address",
        "Date",
        "Outcome",
      ]
    : [
        "Nom",
        "Téléphone",
        "Courriel",
        "Ville ou code postal",
        "Service",
        "Projet",
        "Adresse",
        "Date",
        "Résultat",
      ];
  const status: Record<string, string> = {
    unknown: t("À vérifier", "To review"),
    sold: t("Vendu", "Sold"),
    lost: t("Non vendu", "Not sold"),
  };
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    let valid = true;
    async function list() {
      fail(false);
      try {
        const res = await archive()
          .select("id,payload", { count: "exact" })
          .order("created_at", { ascending: false })
          .order("id")
          .range(offset, offset + pageSize - 1);
        if (res.error) throw res.error;
        if (valid) {
          show(res.data);
          count(res.count);
        }
      } catch {
        if (valid) fail(true);
      }
    }
    void list();
    return () => {
      valid = false;
    };
  }, [offset, revision]);
  const selected = items.filter((x) => x.selected);
  const invalid = (l: Lead) =>
    !l.client_name.trim() && !l.client_email.trim() && !l.client_phone.trim();
  function edit(i: number, changes: Partial<Draft>) {
    set((old) => old.map((x, j) => (i === j ? { ...x, ...changes } : x)));
  }
  async function choose(input: HTMLInputElement) {
    const batch = Array.from(input.files || []);
    input.value = "";
    if (!batch.length || busy) return;
    const run = new AbortController();
    current.current = run;
    report("");
    allow(false);
    const errors: string[] = [],
      rows: Draft[] = [];
    for (const file of batch) {
      const job = new AbortController();
      const stop = () => job.abort();
      run.signal.addEventListener("abort", stop);
      progress(t("Lecture de ", "Reading ") + file.name + "…");
      const timer = setTimeout(stop, 120000);
      try {
        const result = await Promise.race([
          readFile(file, job.signal),
          new Promise<never>((_, reject) =>
            job.signal.addEventListener("abort", () =>
              reject(Error("timeout")),
            ),
          ),
        ]);
        if (!result.length || result.length + rows.length + items.length > 5000)
          throw Error("file");
        rows.push(...result.map((lead) => ({ lead, selected: true })));
      } catch {
        errors.push(file.name);
      } finally {
        clearTimeout(timer);
        run.signal.removeEventListener("abort", stop);
      }
      if (run.signal.aborted) return;
    }
    current.current = undefined;
    set((old) => old.concat(rows));
    warn(errors);
    progress("");
    move(0);
  }
  async function save() {
    if (busy || !allowed || !selected.length) return;
    report("");
    let added = 0,
      done = 0;
    const completed = new Set<Draft>();
    try {
      for (let i = 0; i < selected.length; i += 100) {
        progress(
          t("Enregistrement", "Saving") +
            " " +
            (i + 1) +
            " / " +
            selected.length,
        );
        const group = selected.slice(i, i + 100);
        const records = await Promise.all(
          group.map(async ({ lead }) => ({
            fingerprint: await fingerprint(lead),
            payload: lead,
          })),
        );
        const res = await archive()
          .upsert(records, {
            onConflict: "owner_id,fingerprint",
            ignoreDuplicates: true,
          })
          .select("id");
        if (res.error) throw res.error;
        added += res.data.length;
        done += group.length;
        group.forEach((x) => completed.add(x));
      }
      report(
        t(
          added + " ajout(s) · " + (done - added) + " doublon(s) ignoré(s)",
          added + " added · " + (done - added) + " duplicates skipped",
        ),
      );
    } catch {
      report(
        t(
          "Import interrompu. Les fiches restantes peuvent être réessayées.",
          "Import interrupted. Retry the remaining records.",
        ),
      );
    } finally {
      set((old) => old.filter((x) => !completed.has(x)));
      progress("");
      move(0);
      browse(0);
      refresh((n) => n + 1);
      allow(false);
    }
  }
  function exit() {
    if (
      items.length &&
      !confirm(
        t(
          "Quitter sans enregistrer les fiches restantes?",
          "Discard the remaining unsaved records?",
        ),
      )
    )
      return;
    current.current?.abort();
    close();
  }
  function pager(start: number, size: number, go: (x: number) => void) {
    return (
      size > pageSize && (
        <div className="lb-row">
          <button disabled={!start} onClick={() => go(start - pageSize)}>
            ← {t("Retour", "Back")}
          </button>
          <span>
            {start + 1}–{Math.min(size, start + pageSize)} / {size}
          </span>
          <button
            disabled={start + pageSize >= size}
            onClick={() => go(start + pageSize)}
          >
            {t("Suite", "Next")} →
          </button>
        </div>
      )
    );
  }
  const saving = !!busy && !current.current;
  return (
    <div className="lr-guide lb-scroll" lang={en ? "en" : "fr"}>
      <div className="lb-body">
        <button disabled={saving} onClick={exit}>
          <ArrowLeft size={17} /> Clara
        </button>
        <h1>{t("Importer mes anciens leads", "Import past leads")}</h1>
        <p>
          {t(
            "Ajoutez vos projets en lot, que vous ayez décroché le contrat ou non.",
            "Add past leads in bulk, whether or not you won the job.",
          )}
        </p>
        <section>
          <div className="lb-row">
            <input
              hidden
              ref={files}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv,.tsv,.pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => void choose(e.currentTarget)}
            />
            <input
              hidden
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void choose(e.currentTarget)}
            />
            <button
              className="lb-primary"
              disabled={!!busy}
              onClick={() => files.current?.click()}
            >
              <FileUp size={18} />
              {t("Fichiers", "Files")}
            </button>
            <button disabled={!!busy} onClick={() => camera.current?.click()}>
              <Camera size={18} />
              Photo
            </button>
          </div>
          <p>Excel · CSV · PDF · JPG · PNG · WebP</p>
          <small>
            {t(
              "20 Mo par fichier · 50 pages par PDF · 5 000 fiches par lot. Pour Excel, ajoutez des en-têtes (nom, téléphone, courriel, service, vendu).",
              "20 MB per file · 50 pages per PDF · 5,000 records per batch. Use column headers (name, phone, email, service, sold).",
            )}
          </small>
          <p>
            {t(
              "Lecture sur cet appareil. Seules les fiches choisies seront sauvegardées dans vos archives privées. Aucun envoi automatique.",
              "Files are read on this device. Only selected records are saved to your private archive. No automatic outreach.",
            )}
          </p>
        </section>
        <div role="status">{busy || notice}</div>
        {current.current && (
          <button
            onClick={() => {
              current.current?.abort();
              current.current = undefined;
              progress("");
            }}
          >
            {t("Annuler", "Cancel")}
          </button>
        )}
        {!!issues.length && (
          <p role="alert">
            {t(
              "Fichier illisible, sans coordonnées reconnues ou limite dépassée",
              "Unreadable, no contacts found or limit exceeded",
            )}{" "}
            — {issues.join(", ")}
          </p>
        )}
        {!!items.length && (
          <fieldset disabled={!!busy}>
            <h2>
              {t("À vérifier", "Review")} · {items.length}
            </h2>
            <p>
              {t(
                "Comparez avec vos fichiers. La lecture peut omettre des lignes ou mal associer les coordonnées.",
                "Check against your files. Some rows may be missed or contact details mismatched.",
              )}
            </p>
            <label>
              <input
                type="checkbox"
                checked={selected.length === items.length}
                onChange={(e) => {
                  const checked = e.target.checked;
                  set((old) => old.map((x) => ({ ...x, selected: checked })));
                }}
              />
              {t("Tout sélectionner", "Select all")}
            </label>
            {items
              .slice(page, page + pageSize)
              .map(({ lead, selected }, index) => {
                const i = index + page;
                return (
                  <section key={i}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) =>
                          edit(i, { selected: e.target.checked })
                        }
                      />
                      {lead.client_name ||
                        lead.client_phone ||
                        lead.client_email ||
                        "—"}
                    </label>
                    <div>
                      {[
                        lead.client_phone,
                        lead.client_email,
                        lead.service_requested,
                        lead.date,
                        status[lead.status],
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <details>
                      <summary>
                        {t("Vérifier et corriger", "Review and edit")}
                      </summary>
                      {fields.map((k, j) => (
                        <label key={k}>
                          {labels[j]}
                          {k === "status" ? (
                            <select
                              value={lead.status}
                              onChange={(e) =>
                                edit(i, {
                                  lead: { ...lead, status: e.target.value },
                                })
                              }
                            >
                              {Object.entries(status).map(([v, l]) => (
                                <option key={v} value={v}>
                                  {l}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              value={lead[k]}
                              onChange={(e) =>
                                edit(i, {
                                  lead: { ...lead, [k]: e.target.value },
                                })
                              }
                            />
                          )}
                        </label>
                      ))}
                    </details>
                  </section>
                );
              })}
            {pager(page, items.length, move)}
            <label>
              <input
                type="checkbox"
                checked={allowed}
                onChange={(e) => allow(e.target.checked)}
              />
              {t(
                "Je suis autorisé à enregistrer ces renseignements dans mon espace UNPRO.",
                "I am authorized to store these details in my UNPRO account.",
              )}
            </label>
            <button
              className="lb-primary"
              disabled={
                !allowed ||
                !selected.length ||
                selected.some((x) => invalid(x.lead))
              }
              onClick={save}
            >
              {t("Importer", "Import")} ({selected.length})
            </button>
          </fieldset>
        )}
        <h2>
          {t("Mes archives", "My archive")} · {total}
        </h2>
        {failed && (
          <button onClick={() => refresh((n) => n + 1)}>
            {t(
              "Archives indisponibles · Réessayer",
              "Archive unavailable · Retry",
            )}
          </button>
        )}
        {saved.map(({ id, payload: l }) => (
          <section key={id}>
            <strong>
              {l.client_name} · {status[l.status]}
            </strong>
            <p>
              {fields
                .slice(1, -1)
                .map((k) => l[k])
                .filter(Boolean)
                .join(" · ")}
            </p>
            {l.status !== "sold" && (
              <button
                disabled={!!busy || !!items.length}
                onClick={() => open(l)}
              >
                {t("Préremplir avec Clara", "Fill in with Clara")}
              </button>
            )}
          </section>
        ))}
        {pager(offset, total, browse)}
      </div>
    </div>
  );
}
