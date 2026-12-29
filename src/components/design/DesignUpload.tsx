/**
 * UNPRO Design — Mini Landing Page with Before/After showcase + Upload
 */
import { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, Camera, Image, Sparkles, ArrowRight, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROOM_TYPES } from "./data";
import LikeShareButtons from "@/components/shared/LikeShareButtons";
import { prepareDesignPhoto } from "@/lib/design/photo";
import BeforeAfterComparator, { DIRECTION_LOCK_THRESHOLD_PX } from "./BeforeAfterComparator";

import before1 from "@/assets/design-before-1.jpg";
import after1 from "@/assets/design-after-1.jpg";
import before2 from "@/assets/design-before-2.jpg";
import after2 from "@/assets/design-after-2.jpg";
import before3 from "@/assets/design-before-3.jpg";
import after3 from "@/assets/design-after-3.jpg";

export const HERO_CAROUSEL_INTERVAL_MS = 7000;
export const HERO_CAROUSEL_TRANSITION_S = 0.6;
const HERO_SWIPE_COMMIT_PX = 40;

const SHOWCASES = [
  { before: before1, after: after1, label: "Cuisine", room: "kitchen" },
  { before: before2, after: after2, label: "Salle de bain", room: "bathroom" },
  { before: before3, after: after3, label: "Salon", room: "living_room" },
];

interface Props {
  onUpload: (file: File, roomType?: string) => void;
}

export default function DesignUpload({ onUpload }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [activeShowcase, setActiveShowcase] = useState(0);
  const [showAfter, setShowAfter] = useState(false);
  const [carouselHovered, setCarouselHovered] = useState(false);
  const [carouselFocused, setCarouselFocused] = useState(false);
  const [carouselTouching, setCarouselTouching] = useState(false);
  const [docHidden, setDocHidden] = useState(() => (typeof document !== "undefined" ? document.hidden : false));
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const heroSwipeRef = useRef<{
    mode: "idle" | "pending" | "horizontal" | "vertical";
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
  }>({ mode: "idle", pointerId: null, startX: 0, startY: 0, lastX: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibility = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const carouselPaused = carouselHovered || carouselFocused || carouselTouching || docHidden || prefersReducedMotion;

  // Auto-cycle hero showcase at a calm 7s pace per frame, pausing on interaction, hidden tab or reduced motion.
  useEffect(() => {
    if (carouselPaused) return;
    const timer = window.setTimeout(() => {
      if (!showAfter) {
        setShowAfter(true);
      } else {
        setShowAfter(false);
        setActiveShowcase((p) => (p + 1) % SHOWCASES.length);
      }
    }, HERO_CAROUSEL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeShowcase, showAfter, carouselPaused]);

  const goToShowcase = useCallback((index: number) => {
    setActiveShowcase((index + SHOWCASES.length) % SHOWCASES.length);
    setShowAfter(false);
  }, []);

  const resetHeroSwipe = useCallback(() => {
    heroSwipeRef.current = { mode: "idle", pointerId: null, startX: 0, startY: 0, lastX: 0 };
    setCarouselTouching(false);
  }, []);

  const onHeroPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, input")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setCarouselTouching(true);
    heroSwipeRef.current = {
      mode: "pending",
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
    };
  }, []);

  const onHeroPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const s = heroSwipeRef.current;
    if (s.mode === "idle" || s.mode === "vertical" || s.pointerId !== e.pointerId) return;
    s.lastX = e.clientX;
    if (s.mode === "pending") {
      const absX = Math.abs(e.clientX - s.startX);
      const absY = Math.abs(e.clientY - s.startY);
      if (Math.max(absX, absY) < DIRECTION_LOCK_THRESHOLD_PX) return;
      s.mode = absX > absY * 1.15 ? "horizontal" : "vertical";
    }
  }, []);

  const onHeroPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = heroSwipeRef.current;
      if (s.pointerId !== e.pointerId) return;
      if (s.mode === "horizontal") {
        const dx = e.clientX - s.startX;
        if (dx <= -HERO_SWIPE_COMMIT_PX) goToShowcase(activeShowcase + 1);
        else if (dx >= HERO_SWIPE_COMMIT_PX) goToShowcase(activeShowcase - 1);
      }
      resetHeroSwipe();
    },
    [activeShowcase, goToShowcase, resetHeroSwipe],
  );

  const handleFile = useCallback(async (f: File) => {
    setPreparing(true);
    setUploadError(null);
    try {
      const prepared = await prepareDesignPhoto(f);
      const reader = new FileReader();
      const image = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(prepared);
      });
      setFile(prepared);
      setPreview(image);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Impossible de lire cette photo.");
    } finally { setPreparing(false); }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, [handleFile]);

  const handleSubmit = () => {
    if (file) onUpload(file, selectedRoom ?? undefined);
  };

  const clearPreview = () => {
    setPreview(null);
    setFile(null);
    setSelectedRoom(null);
  };

  const scrollToUpload = () => {
    uploadRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const current = SHOWCASES[activeShowcase];

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* ─── HERO with Aura ─── */}
      <section className="relative min-h-[85vh] flex flex-col items-center justify-center px-4 py-16 overflow-hidden">
        {/* Aura background blobs */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-[-20%] left-[-10%] w-[60vw] h-[60vw] rounded-full bg-primary/8 blur-[120px] animate-pulse" />
          <div className="absolute bottom-[-15%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-secondary/6 blur-[100px] animate-pulse" style={{ animationDelay: "1.5s" }} />
          <div className="absolute top-[30%] right-[10%] w-[30vw] h-[30vw] rounded-full bg-accent/5 blur-[80px] animate-pulse" style={{ animationDelay: "3s" }} />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 text-center max-w-3xl mx-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-5"
          >
            <Sparkles className="w-4 h-4" />
            UNPRO Design
          </motion.div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold text-foreground mb-4 leading-[1.1]">
            Visualisez votre
            <br />
            <span className="text-primary">rénovation</span> par IA
          </h1>

          <p className="text-muted-foreground text-lg sm:text-xl max-w-lg mx-auto mb-8">
            Téléversez une photo de votre pièce. L'IA génère des concepts de design en quelques secondes.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button size="lg" className="gap-2 h-12 text-base font-semibold px-8" onClick={scrollToUpload}>
              <Upload className="w-5 h-5" />
              Commencer maintenant
            </Button>
          </div>
        </motion.div>

        {/* ─── Before / After Showcase ─── */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-2xl mx-auto mt-12"
        >
          <div
            data-testid="design-hero-carousel"
            className="relative rounded-2xl overflow-hidden shadow-[var(--shadow-2xl)] border border-border bg-card"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setCarouselHovered(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setCarouselHovered(false);
            }}
            onFocusCapture={(e) => {
              if (e.target.matches?.(":focus-visible")) setCarouselFocused(true);
            }}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setCarouselFocused(false);
            }}
          >
            {/* Image container */}
            <div
              data-testid="design-hero-stage"
              className="relative aspect-[3/2] overflow-hidden touch-pan-y select-none"
              onPointerDown={onHeroPointerDown}
              onPointerMove={onHeroPointerMove}
              onPointerUp={onHeroPointerUp}
              onPointerCancel={resetHeroSwipe}
            >
              <AnimatePresence initial={false}>
                <motion.img
                  key={`${activeShowcase}-${showAfter ? "after" : "before"}`}
                  src={showAfter ? current.after : current.before}
                  alt={showAfter ? "Après" : "Avant"}
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : HERO_CAROUSEL_TRANSITION_S,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </AnimatePresence>

              {/* Label badge */}
              <div className="absolute top-4 left-4 z-20 pointer-events-none">
                <span className={`
                  px-3 py-1.5 rounded-lg text-sm font-semibold backdrop-blur-md
                  ${showAfter
                    ? "bg-primary/90 text-primary-foreground"
                    : "bg-background/80 text-foreground"
                  }
                `}>
                  {showAfter ? "✨ Après — IA" : "Avant"}
                </span>
              </div>

              {/* Room label */}
              <div className="absolute bottom-4 left-4 z-20 pointer-events-none">
                <span className="px-3 py-1.5 rounded-lg text-xs font-medium bg-background/70 backdrop-blur-md text-muted-foreground">
                  {current.label}
                </span>
              </div>

              {/* Navigation arrows */}
              <div className="absolute bottom-4 right-4 z-20 flex gap-2">
                <button
                  type="button"
                  aria-label="Exemple précédent"
                  onClick={() => goToShowcase(activeShowcase - 1)}
                  className="w-8 h-8 rounded-full bg-background/70 backdrop-blur-md flex items-center justify-center hover:bg-background/90 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 text-foreground" />
                </button>
                <button
                  type="button"
                  aria-label="Exemple suivant"
                  onClick={() => goToShowcase(activeShowcase + 1)}
                  className="w-8 h-8 rounded-full bg-background/70 backdrop-blur-md flex items-center justify-center hover:bg-background/90 transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-foreground" />
                </button>
              </div>
            </div>

            {/* Dots */}
            <div className="flex items-center justify-center gap-2 py-3 bg-card">
              {SHOWCASES.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Voir l'exemple ${s.label}`}
                  aria-pressed={i === activeShowcase}
                  onClick={() => goToShowcase(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === activeShowcase ? "w-6 bg-primary" : "w-1.5 bg-border hover:bg-muted-foreground/40"
                  }`}
                />
              ))}
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── Stats bar ─── */}
      <section className="border-y border-border bg-card/50 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto grid grid-cols-3 divide-x divide-border">
          {[
            { value: "IA", label: "concept personnalisé" },
            { value: "1", label: "variation à la fois" },
            { value: "100%", label: "gratuit pour essayer" },
          ].map((s) => (
            <div key={s.label} className="py-5 text-center">
              <div className="text-xl sm:text-2xl font-display font-bold text-primary">{s.value}</div>
              <div className="text-xs sm:text-sm text-muted-foreground mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Upload Section ─── */}
      <section ref={uploadRef} className="relative py-16 sm:py-24 px-4">
        {/* Subtle aura */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-[20%] left-[50%] -translate-x-1/2 w-[50vw] h-[40vw] rounded-full bg-primary/5 blur-[100px]" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground mb-3">
              À votre tour
            </h2>
            <p className="text-muted-foreground max-w-md mx-auto">
              Téléversez une photo et découvrez le potentiel de votre espace.
            </p>
          </div>

          <AnimatePresence mode="wait">
            {!preview ? (
              <motion.div
                key="dropzone"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`
                  relative cursor-pointer rounded-2xl border-2 border-dashed p-10 sm:p-12
                  transition-all duration-300 group bg-card/60 backdrop-blur-sm
                  ${dragOver
                    ? "border-primary bg-primary/5 shadow-[var(--shadow-glow)]"
                    : "border-border hover:border-primary/50 hover:bg-muted/30"
                  }
                `}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label="Choisir une photo dans la galerie"
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = "";
                  }}
                />
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
                  aria-label="Prendre une photo avec la caméra"
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
                <div className="flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/15 transition-colors">
                    <Upload className="w-7 h-7 text-primary" />
                  </div>
                  <div className="text-center">
                    <p className="text-foreground font-semibold text-lg">
                      Glissez votre photo ici
                    </p>
                    <p className="text-muted-foreground text-sm mt-1">
                      ou cliquez pour parcourir • JPG, PNG, WebP
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 mt-2">
                    <Button variant="outline" size="sm" className="gap-2" onClick={(e) => { e.stopPropagation(); cameraRef.current?.click(); }}>
                      <Camera className="w-4 h-4" />
                      Prendre une photo
                    </Button>
                    <Button variant="outline" size="sm" className="gap-2" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}>
                      <Image className="w-4 h-4" />
                      Galerie
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="preview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-6"
              >
                <div className="relative rounded-2xl overflow-hidden bg-card border border-border shadow-[var(--shadow-lg)]">
                  <img src={preview} alt="Aperçu" className="w-full h-64 md:h-80 object-cover" />
                  <button
                    onClick={clearPreview}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center hover:bg-background transition-colors"
                  >
                    <X className="w-4 h-4 text-foreground" />
                  </button>
                  <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-background/80 backdrop-blur-sm text-sm text-foreground font-medium">
                    Photo prête
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-3">
                    Quel type de pièce ? (optionnel — l'IA peut le détecter)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ROOM_TYPES.map((room) => (
                      <button
                        key={room.key}
                        onClick={() => setSelectedRoom(selectedRoom === room.key ? null : room.key)}
                        className={`
                          px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200
                          ${selectedRoom === room.key
                            ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
                            : "bg-card border border-border text-foreground hover:border-primary/50"
                          }
                        `}
                      >
                        <span className="mr-1.5">{room.icon}</span>
                        {room.label}
                      </button>
                    ))}
                  </div>
                </div>

                <Button onClick={handleSubmit} size="lg" className="w-full gap-2 h-12 text-base font-semibold">
                  <Sparkles className="w-5 h-5" />
                  Commencer le design
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          {preparing && <p className="mt-3 text-sm text-muted-foreground" role="status">Préparation de votre photo…</p>}
          {uploadError && <p className="mt-3 text-sm text-destructive" role="alert">{uploadError}</p>}
        </div>
      </section>

      {/* ─── Before/After Grid ─── */}
      <section className="py-16 px-4 bg-muted/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground text-center mb-10">
            Des transformations <span className="text-primary">spectaculaires</span>
          </h2>
          <div className="grid sm:grid-cols-3 gap-5">
            {SHOWCASES.map((s, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.12, duration: 0.5 }}
                className="relative rounded-2xl overflow-hidden border border-border bg-card shadow-[var(--shadow-sm)]"
              >
                <div className="relative">
                  <BeforeAfterComparator
                    before={s.before}
                    after={s.after}
                    ariaLabel={`Comparateur Avant Après — ${s.label}`}
                    testId={`before-after-card-${s.room}`}
                  />
                  <div className="absolute top-3 right-3 z-20">
                    <LikeShareButtons
                      entityType="design_image"
                      entityId={`showcase-${s.room}`}
                      size="sm"
                      shareTitle={`Transformation ${s.label} — UNPRO Design`}
                    />
                  </div>
                </div>
                <div className="p-3 text-center">
                  <span className="text-sm font-medium text-foreground">{s.label}</span>
                  <p className="text-xs text-muted-foreground mt-0.5">Glissez pour comparer</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Vote Section ─── */}
      <section className="relative py-16 px-4 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute bottom-0 left-[30%] w-[40vw] h-[30vw] rounded-full bg-primary/6 blur-[100px]" />
        </div>
        <div className="relative z-10 text-center max-w-lg mx-auto">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground mb-3">
            Votez sur des projets récents
          </h2>
          <p className="text-muted-foreground mb-6">
            C'est gratuit et instantané.
          </p>
          <Button size="lg" className="gap-2 h-12 text-base font-semibold px-10" onClick={scrollToUpload}>
            <Upload className="w-5 h-5" />
            Téléverser ma photo
          </Button>
        </div>
      </section>
    </div>
  );
}
