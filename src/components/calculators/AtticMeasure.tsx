import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  footprint,
  readRoll,
  positive,
  usableArea,
  type Point,
} from "@/lib/atticMeasure";

export default function AtticMeasure({
  fr,
  apply,
}: {
  fr: boolean;
  apply: (area: number, method: "satellite" | "roll") => void;
}) {
  const t = (a: string, b: string) => (fr ? a : b);
  const [photo, setPhoto] = useState("");
  const [size, setSize] = useState([0, 0]);
  const [points, setPoints] = useState<Point[]>([]);
  const [scale, setScale] = useState("");
  const [floors, setFloors] = useState("");
  const [rollError, setRollError] = useState(false);
  const [total, setTotal] = useState("");
  const [excluded, setExcluded] = useState("");
  const [error, setError] = useState(false);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  const measured = footprint(points, positive(scale));
  const levels = positive(floors);
  const roll =
    Number.isInteger(levels) && levels > 0 ? positive(total) / levels : 0;
  const field = (label: string, value: string, set: (s: string) => void) => (
    <label className="block">
      {label}
      <Input
        inputMode="decimal"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
  const choose = (m: number, method: "satellite" | "roll") => {
    const area = usableArea(m, excluded);
    return (
      <Button
        type="button"
        disabled={!area}
        onClick={() => apply(area, method)}
      >
        {area
          ? t("Utiliser " + area + " pi²", "Use " + area + " ft²")
          : t("Mesure à compléter", "Complete measurement")}
      </Button>
    );
  };
  return (
    <section id="isr" className="scroll-mt-24 rounded-2xl border p-4 space-y-4">
      <h2 className="text-xl font-semibold">
        {t(
          "Clara · Quelle surface faut-il isoler ?",
          "Clara · How much area needs insulation?",
        )}
      </h2>
      <p>
        {t(
          "Choisissez une méthode ou saisissez directement la surface plus bas. Vérifiez la mesure avant de continuer.",
          "Choose a method or enter the area below. Check the result before continuing.",
        )}
      </p>
      {field(
        t(
          "Garage, débords et autres surfaces à exclure (pi²)",
          "Garage, overhangs and other exclusions (ft²)",
        ),
        excluded,
        setExcluded,
      )}
      <details className="space-y-3">
        <summary className="cursor-pointer font-semibold">
          {t("Tracer sur une vue satellite", "Trace a satellite image")}
        </summary>
        <p>
          {t(
            "Importez une capture verticale avec une échelle en mètres. Elle reste sur cet appareil. Touchez les deux bouts de la barre d’échelle, puis chaque coin du toit dans l’ordre.",
            "Open a top-down screenshot with a metric scale. It stays on this device. Tap both ends of the scale bar, then each roof corner in order.",
          )}
        </p>
        <input
          className="max-w-full"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label={t("Capture satellite", "Satellite screenshot")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const ok =
              file.size <= 12 * 1024 * 1024 &&
              ["image/png", "image/jpeg", "image/webp"].includes(file.type);
            setPoints([]);
            setSize([0, 0]);
            setError(!ok);
            setPhoto(ok ? URL.createObjectURL(file) : "");
          }}
        />
        {error && (
          <p role="alert">
            {t(
              "Image illisible. Utilisez un JPG, PNG ou WebP de 12 Mo maximum.",
              "Cannot read image. Use JPG, PNG or WebP up to 12 MB.",
            )}
          </p>
        )}
        {field(
          t("Distance indiquée (m)", "Scale distance (m)"),
          scale,
          setScale,
        )}
        {photo && (
          <>
            <div className="relative">
              <img
                src={photo}
                className="block w-full"
                alt={t("Toit à tracer", "Roof to trace")}
                onError={() => setError(true)}
                onLoad={(e) =>
                  setSize([
                    e.currentTarget.naturalWidth,
                    e.currentTarget.naturalHeight,
                  ])
                }
              />
              {size[0] > 0 && (
                <svg
                  className="absolute inset-0 w-full h-full cursor-crosshair"
                  viewBox={"0 0 " + size.join(" ")}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setPoints([
                      ...points,
                      [
                        ((e.clientX - r.left) * size[0]) / r.width,
                        ((e.clientY - r.top) * size[1]) / r.height,
                      ],
                    ]);
                  }}
                >
                  <polyline
                    points={points.slice(0, 2).join(" ")}
                    stroke="yellow"
                    strokeWidth={size[0] / 160}
                  />
                  <polygon
                    points={points.slice(2).join(" ")}
                    fill="#00ffff44"
                    stroke="cyan"
                    strokeWidth={size[0] / 160}
                  />
                  {points.map(([x, y], i) => (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={size[0] / 90}
                      fill={i < 2 ? "yellow" : "cyan"}
                      stroke="black"
                    />
                  ))}
                </svg>
              )}
            </div>
            <p aria-live="polite">
              {points.length < 2
                ? t("Échelle", "Scale") + " " + points.length + "/2"
                : t("Coins du toit", "Roof corners") +
                  " · " +
                  (points.length - 2)}
            </p>
            <Button
              variant="outline"
              onClick={() => setPoints(points.slice(0, -1))}
            >
              {t("Annuler un point", "Undo point")}
            </Button>{" "}
            {choose(measured, "satellite")}
          </>
        )}
      </details>
      <details className="space-y-3">
        <summary className="cursor-pointer font-semibold">
          {t("Utiliser mon rôle d’évaluation", "Use my assessment roll")}
        </summary>
        <p>
          <a
            className="underline"
            href="https://montreal.ca/consulter-les-roles-devaluation-fonciere"
            target="_blank"
            rel="noreferrer"
          >
            Montréal
          </a>{" "}
          ·{" "}
          <a
            className="underline"
            href="https://portailcrm-b.laval.ca/online-services/"
            target="_blank"
            rel="noreferrer"
          >
            Laval
          </a>
        </p>
        <p>
          {t(
            "Recopiez l’aire totale des étages hors sol du bâtiment, jamais celle du terrain. Approximation valable seulement si les étages ont la même superficie sous un seul entretoit.",
            "Enter total above-ground floor area, excluding land. Only for equal floors under a single attic.",
          )}
        </p>
        <label className="block">
          {t(
            "Collez les lignes « Aire d’étages » et « Nombre d’étages » du rôle. Lecture locale uniquement.",
            "Paste the French floor area and floor count lines. Processed locally only.",
          )}
          <input
            className="block w-full rounded border p-3"
            value=""
            onChange={() => {}}
            onPaste={(e) => {
              e.preventDefault();
              const parsed = readRoll(e.clipboardData.getData("text/plain"));
              setRollError(!parsed);
              setTotal(parsed?.area ?? "");
              setFloors(parsed?.floors ?? "");
            }}
            placeholder={t(
              "Coller ici ou saisir ci-dessous",
              "Paste here or enter below",
            )}
          />
        </label>
        {rollError && (
          <p role="alert">
            {t(
              "Lecture ambiguë. Saisissez les valeurs ci-dessous.",
              "Ambiguous data. Enter values below.",
            )}
          </p>
        )}
        {field(
          t("Aire des étages (m²)", "Total floor area (m²)"),
          total,
          setTotal,
        )}
        {field(
          t("Nombre d’étages inclus", "Floors included"),
          floors,
          setFloors,
        )}
        {choose(roll, "roll")}
      </details>
    </section>
  );
}
