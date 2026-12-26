export const fields = [
  "client_name",
  "client_phone",
  "client_email",
  "city_or_postal",
  "service_requested",
  "project_description",
  "address",
  "date",
  "status",
  "invitation_proof",
  "invitation_lang",
] as const;
export type Lead = Record<(typeof fields)[number], string>;
export const empty = (): Lead =>
  ({
    ...Object.fromEntries(fields.map((k) => [k, ""])),
    status: "unknown",
  }) as Lead;
const clean = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const phone = /(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/;
const email = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
export function outcome(s: string) {
  const v = clean(s);
  if (
    /^(non vendu|non vendue|non|no|perdu|perdue|lost|not sold|unsold|closed lost|0)$/.test(
      v,
    )
  )
    return "lost";
  if (/^(vendu|vendue|oui|yes|gagne|gagnee|won|sold|closed won|1)$/.test(v))
    return "sold";
  return "unknown";
}
const aliases = [
  "client|name|nom|nom complet|client name|nom du client|proprietaire|customer|customer name|full name|homeowner|contact|nom client|first name|last name|prenom|nom de famille",
  "tel|telephone|phone|phone number|numero de telephone|mobile|cellulaire|cell|telephone client",
  "email|e mail|mail|courriel|adresse courriel",
  "ville|city|postal code|code postal|ville ou code postal|zip|city or postal code",
  "service|service recherche|travaux|metier|trade|type de travaux|specialite",
  "projet|description|project|notes|project description|description du projet|details",
  "address|adresse|street|adresse du projet",
  "date|date du lead|lead date|created at",
  "vendu|sold|statut|status|issue|resultat|vente|outcome|stage",
  "preuve invitation unpro|unpro invitation proof",
  "langue|language|lang",
];
export function tableRows(rows: string[][]) {
  const head = rows
    .slice(0, 20)
    .map((row) =>
      row.map((s) => aliases.findIndex((a) => a.split("|").includes(clean(s)))),
    );
  const n = head.findIndex((row) => row.some((k) => k >= 0 && k <= 2));
  if (n < 0) return rows.flatMap((r) => textRows(r.join(" ")));
  return rows
    .slice(n + 1)
    .map((row) => {
      const lead = empty();
      head[n].forEach((i, j) => {
        const val = String(row[j] ?? "").trim();
        if (i < 0 || !val) return;
        const key = fields[i];
        lead[key] =
          key === "status"
            ? outcome(val)
            : [lead[key], val].filter(Boolean).join(" ");
      });
      return lead;
    })
    .filter((l) => l.client_name || l.client_phone || l.client_email);
}
export function textRows(text: string) {
  const result: Lead[] = [];
  let pending: string[] = [];
  for (const line of text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const tel = line.match(phone)?.[0],
      mail = line.match(email)?.[0];
    if (!tel && !mail) {
      pending.push(line);
      continue;
    }
    const prev = result.at(-1);
    const name = line
      .split(phone)[0]
      .split(email)[0]
      .replace(
        /(?:tél(?:éphone)?|phone|cell|mobile|courriel|e-?mail|tel)\s*:\s*$/i,
        "",
      )
      .replace(/^(nom|name|client)\s*:\s*/i, "")
      .trim();
    if (
      !name &&
      !pending.length &&
      prev &&
      (!tel || !prev.client_phone) &&
      (!mail || !prev.client_email)
    ) {
      if (tel) prev.client_phone = tel;
      if (mail) prev.client_email = mail;
      continue;
    }
    const info = line
      .replace(phone, "")
      .replace(email, "")
      .replace(name, "")
      .trim();
    const status = clean(info).match(
      /\b(non vendu|not sold|unsold|sold|vendu|perdu|won|lost)\b/,
    )?.[0];
    result.push({
      ...empty(),
      client_name:
        name || pending.at(-1)?.replace(/^(nom|name|client)\s*:\s*/i, "") || "",
      client_phone: tel || "",
      client_email: mail || "",
      project_description: info,
      status: outcome(status || ""),
    });
    pending = [];
  }
  if (result.length && pending.length)
    result[result.length - 1].project_description += " " + pending.join(" ");
  return result;
}
export async function fingerprint(l: Lead) {
  const contact =
    l.client_phone.replace(/\D/g, "").slice(-10) ||
    l.client_email.toLowerCase().trim() ||
    clean(l.client_name);
  const key = JSON.stringify([
    contact,
    clean(l.service_requested),
    clean(l.date),
    clean(l.address),
    clean(l.project_description),
  ]);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return Array.from(new Uint8Array(hash), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}

// Only download fixed parser assets. Documents and OCR stay in this browser.
const cdn = "https://cdn.jsdelivr.net/npm/";
const pdf = cdn + "pdfjs-dist@4.10.38/build/";
const tess = cdn + "tesseract.js@6.0.1/dist/";
const scripts = new Map<string, Promise<any>>();
function library(name: string, src: string, hash: string) {
  if (!scripts.has(name))
    scripts.set(
      name,
      new Promise((resolve, reject) => {
        const el = document.createElement("script");
        if (src.endsWith(".mjs")) el.type = "module";
        el.crossOrigin = "anonymous";
        el.integrity = "sha384-" + hash;
        el.src = src;
        el.onerror = () => {
          scripts.delete(name);
          reject(Error("library"));
        };
        el.onload = () => resolve((window as any)[name]);
        document.head.append(el);
      }),
    );
  return scripts.get(name)!;
}
export async function readFile(
  file: File,
  signal: AbortSignal,
): Promise<Lead[]> {
  if (file.size > 20 * 1024 * 1024 || !file.size) throw Error("size");
  if (/\.(xlsx?|csv|tsv)$/i.test(file.name)) {
    const x = await library(
      "XLSX",
      "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
      "EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT",
    );
    const data = /\.[ct]sv$/i.test(file.name)
      ? await file.text()
      : await file.arrayBuffer();
    const book = x.read(data, {
      type: typeof data === "string" ? "string" : "array",
      raw: true,
      sheetRows: 5002,
      dense: true,
    });
    return book.SheetNames.flatMap((name: string) => {
      const sheet = book.Sheets[name];
      if (
        sheet["!fullref"] ||
        (sheet["!ref"] && x.utils.decode_range(sheet["!ref"]).e.c > 255)
      )
        throw Error("limit");
      return tableRows(
        x.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: "",
          blankrows: false,
        }),
      );
    });
  }
  let worker: any;
  const release = () => worker?.terminate();
  signal.addEventListener("abort", release);
  async function scan(image: File | HTMLCanvasElement) {
    signal.throwIfAborted();
    if (!worker) {
      const t = await library(
        "Tesseract",
        tess + "tesseract.min.js",
        "r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED",
      );
      worker = await t.createWorker(["fra", "eng"], 1, {
        workerPath: tess + "worker.min.js",
        corePath: cdn + "tesseract.js-core@6.0.0",
        errorHandler: () => {},
      });
    }
    signal.throwIfAborted();
    return textRows((await worker.recognize(image)).data.text);
  }
  try {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      if (
        !/^image\/(png|jpeg|webp)$/i.test(file.type) &&
        !/\.(jpe?g|png|webp)$/i.test(file.name)
      )
        throw Error("format");
      return await scan(file);
    }
    const lib = await library(
      "pdfjsLib",
      pdf + "pdf.min.mjs",
      "+0ti2moQlmLN7WZHE2RHIf5lV8hHxhxEalN0il3YZceG26fUPyOkR0hp9daxk1i7",
    );
    lib.GlobalWorkerOptions.workerSrc = pdf + "pdf.worker.min.mjs";
    const doc = await lib.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
    }).promise;
    const leads: Lead[] = [];
    try {
      if (doc.numPages > 50) throw Error("limit");
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        const page = await doc.getPage(i);
        let y = NaN,
          str = "";
        for (const item of (await page.getTextContent()).items) {
          if (!item.str?.trim()) continue;
          if (Math.abs(y - item.transform[5]) > 3) str += "\n";
          y = item.transform[5];
          str += item.str + " ";
        }
        const rows = textRows(str);
        if (rows.length) leads.push(...rows);
        else {
          const canvas = document.createElement("canvas"),
            v = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(2.5, 2400 / Math.max(v.width, v.height)),
          });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({
            canvasContext: canvas.getContext("2d"),
            viewport,
          }).promise;
          leads.push(...(await scan(canvas)));
        }
        page.cleanup();
      }
      return leads;
    } finally {
      await doc.destroy();
    }
  } finally {
    signal.removeEventListener("abort", release);
    release();
  }
}
