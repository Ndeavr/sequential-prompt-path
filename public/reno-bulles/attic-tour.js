(() => {
  const tour = document.createElement("dialog");
  tour.id = "isrTour";
  tour.setAttribute("aria-labelledby", "tourTitle");
  tour.innerHTML = `
 <div class="tourHeader"><div><small>ISR &nbsp; / &nbsp; MAISON 3D</small><h2 id="tourTitle">Sous votre toit</h2></div>
 <button aria-label="Fermer la visite" id="tourClose">×</button></div>
 <canvas aria-label="Maison en 3D. Glissez horizontalement ou utilisez les flèches pour la tourner." tabindex="0"></canvas>
 <p class="hint">Glissez pour tourner · Simulation illustrative</p>
 <div class="modes" role="group" aria-label="Vue de la maison">
 <button>Maison</button><button>Toit levé</button><button>Avant</button><button>Après</button></div>
 <div class="claraCopy"><strong>✦ &nbsp; Clara</strong><button id="tourListen" type="button">▶ Écouter Clara</button><p aria-live="polite"></p></div>
 <button id="tourNext">Soulever le toit ↑</button>
 <a href="/subventions/renoclimat#isr">Calculer mon isolation →</a>`;
  document.body.append(tour);
  const buttons = [...tour.querySelectorAll(".modes button")];
  const atticLines = [
    "Je vous montre où la chaleur peut s’échapper en hiver. Soulevez le toit pour découvrir l’entretoit.",
    "La couche rose représente l’isolant au-dessus du plafond. Regardons ce qui peut se passer si cette couche est trop mince.",
    "Dans cet exemple, les zones chaudes du toit indiquent des pertes de chaleur possibles. Comparez avec une couche continue d’isolant.",
    "Le toit paraît plus froid, car davantage de chaleur reste dans la maison. Calculons ce qu’il faudrait ajouter chez vous.",
  ];
  const audio = new Audio();
  audio.preload = "none";
  const listen = tour.querySelector("#tourListen");
  const atticCues = [0, 2.39, 7.85, 11.62];
  function silence() {
    audio.pause();
    listen.textContent = "▶ Écouter Clara";
  }
  function narrate() {
    audio.currentTime = cues[mode];
    audio.play().catch((e) => {
      if (e.name !== "AbortError") listen.textContent = "Réessayer la voix";
    });
  }
  listen.onclick = () => (audio.paused ? narrate() : silence());
  audio.onplaying = () => (listen.textContent = "Ⅱ Arrêter la voix");
  audio.onended = silence;
  audio.ontimeupdate = () => {
    if (!tour.open || audio.paused) return;
    const stage = cues.filter((t) => t <= audio.currentTime).length - 1;
    if (stage !== mode && stage >= 0) select(stage, true);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) silence();
  });
  window.addEventListener("pagehide", silence);
  const atticActions = [
    "Soulever le toit ↑",
    "Voir la simulation thermique",
    "Comparer après isolation",
    "Revoir la maison",
  ];
  let drain = false,
    lines = atticLines,
    actions = atticActions,
    cues = atticCues;
  const link = tour.querySelector("a");
  const calculator = document.createElement("details");
  calculator.id = "drainEstimate";
  calculator.innerHTML = `
    <summary>Estimer la longueur du drain</summary>
    <p>Pour une fondation rectangulaire, indiquez les dimensions extérieures en pieds. Pour une partie seulement ou une forme irrégulière, entrez la longueur mesurée.</p>
    <label>Section à vérifier<select><option>Tout le périmètre</option><option>Longueur mesurée</option></select></label>
    <div><label>Longueur (pi)<input inputmode="decimal"></label>
    <label>Largeur (pi)<input inputmode="decimal"></label></div>
    <label>Tarif obtenu ($/pi, facultatif)<input inputmode="decimal"></label>
    <output aria-live="polite"></output>
    <p>Estimation indicative hors taxes et extras. Une inspection peut préciser la cause de l’humidité et les travaux utiles.</p>`;
  link.before(calculator);
  const [length, width, rate] = calculator.querySelectorAll("input");
  function estimate() {
    if (!drain) return;
    const partial = calculator.querySelector("select").selectedIndex === 1;
    width.parentElement.hidden = partial;
    const value = (el) =>
      /^\d{1,5}([.,]\d{1,2})?$/.test(el.value.trim())
        ? Number(el.value.trim().replace(",", "."))
        : 0;
    const feet = partial
      ? value(length)
      : value(length) && value(width)
        ? 2 * (value(length) + value(width))
        : 0;
    const valid = feet > 0 && feet <= 10000;
    const qty = valid
      ? feet.toLocaleString("fr-CA", { maximumFractionDigits: 2 }) + " pi"
      : "";
    const cost = rate.value.trim()
      ? value(rate)
        ? " · " +
          (feet * value(rate)).toLocaleString("fr-CA", {
            style: "currency",
            currency: "CAD",
          })
        : " · Tarif à vérifier"
      : "";
    calculator.querySelector("output").textContent = valid
      ? qty + cost
      : "Indiquez les mesures en pieds.";
    const summary =
      "Je cherche un spécialiste du drain français pour une inspection des fondations." +
      (valid
        ? " " +
          (partial ? "Longueur à vérifier" : "Périmètre estimé") +
          " de " +
          qty +
          ", à confirmer sur place."
        : "");
    link.href = "/conversation?" + new URLSearchParams({ q: summary });
  }
  calculator.oninput = estimate;
  function configure(isDrain) {
    drain = isDrain;
    lines = drain
      ? [
          "De l’humidité au sous-sol après la pluie ? Regardons sous terre.",
          "Au pied des fondations, le drain français recueille l’eau qui traverse la pierre concassée.",
          "Si le drain se bouche, l’eau peut s’accumuler contre les murs. L’humidité peut aussi avoir d’autres causes.",
          "Un drain fonctionnel dirige l’eau vers une sortie. Estimons la longueur à vérifier.",
        ]
      : atticLines;
    cues = drain ? [0, 2.5, 7.5, 9.8] : atticCues;
    actions = drain
      ? [
          "Voir sous terre ↓",
          "Simuler une obstruction",
          "Voir l’eau s’écouler",
          "Revoir la maison",
        ]
      : atticActions;
    const names = drain
      ? ["Maison", "Drain", "Obstrué", "Dégagé"]
      : ["Maison", "Toit levé", "Avant", "Après"];
    buttons.forEach((b, i) => (b.textContent = names[i]));
    tour.querySelector("small").textContent = drain
      ? "UNPRO  /  MAISON 3D"
      : "ISR  /  MAISON 3D";
    tour.querySelector("h2").textContent = drain
      ? "Le drain français"
      : "Sous votre toit";
    calculator.hidden = !drain;
    calculator.open = false;
    link.textContent = drain
      ? "Trouver un spécialiste avec Clara →"
      : "Calculer mon isolation →";
    if (drain) estimate();
    else link.href = "/subventions/renoclimat#isr";
    audio.src = drain
      ? "/reno-bulles/drain-mathilde.mp3"
      : "/reno-bulles/attic-mathilde.mp3";
  }
  let mode = 0,
    model,
    paused,
    wasSpoken;
  const next = tour.querySelector("#tourNext");
  function select(index, synced = false) {
    if (!synced && !audio.paused) audio.currentTime = cues[index];
    mode = index;
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === mode)),
    );
    tour.querySelector(".claraCopy p").textContent = lines[mode];
    tour.querySelector(".hint").textContent = drain
      ? "Simulation illustrative · Glissez pour tourner"
      : mode < 2
        ? "Glissez pour tourner · Simulation illustrative"
        : "Simulation thermique · Aucune mesure réelle";
    next.textContent = actions[mode];
    tour.dataset.mode = String(mode);
    if (drain && mode === 3) calculator.open = true;
    model?.show(mode);
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  next.onclick = () => select((mode + 1) % 4);
  tour.querySelector("#tourClose").onclick = () => tour.close();
  tour.onclose = () => {
    silence();
    model?.dispose();
    model = null;
    window.setClaraVoicePaused?.(paused, false);
    spoken = wasSpoken;
  };
  async function open(isDrain = false) {
    if (tour.open) return;
    configure(isDrain === true);
    paused = window.claraVoicePaused;
    wasSpoken = spoken;
    window.cancelClaraIntro?.();
    window.setClaraVoicePaused?.(true, false);
    tour.showModal();
    select(0);
    tour.scrollTop = 0;
    if (!paused && navigator.userActivation?.isActive) narrate();
    try {
      const { house } = await import("./attic-house.js?v=drain1");
      if (!tour.open) return;
      model = house(tour.querySelector("canvas"), drain);
      if (!model) throw Error("canvas");
      select(mode, true);
    } catch {
      silence();
      listen.hidden = true;
      tour.querySelector("canvas").hidden = true;
      tour.querySelector(".modes").hidden = true;
      next.hidden = true;
      tour.querySelector(".hint").textContent = "Vue 3D indisponible";
      tour.querySelector(".claraCopy p").textContent = drain
        ? "Estimez la longueur à vérifier ci-dessous."
        : "Vous pouvez mesurer votre entretoit dans le calculateur.";
    }
  }
  document.addEventListener(
    "click",
    (e) => {
      if (e.target.closest("#atticMeasureLink,#isrMeasure,#atticGuide")) {
        e.preventDefault();
        open();
      }
    },
    true,
  );
  const guide = document.createElement("a");
  guide.id = "atticGuide";
  guide.href = "/subventions/renoclimat#isr";
  guide.textContent = "Visiter la maison 3D avec Clara →";
  get("answers").after(guide);
  const drainGuide = document.createElement("button");
  drainGuide.id = "drainGuide";
  drainGuide.type = "button";
  drainGuide.textContent = "Voir le drain français en 3D →";
  drainGuide.onclick = () => open(true);
  guide.after(drainGuide);
  function refresh() {
    const f = dialogue.facts;
    drainGuide.hidden =
      !!window.claraCampaignEnglish ||
      !/drain fran|drain de fondation|french drain|drainage.*fondation|infiltration.*sous.sol/i.test(
        [f.service, f.surface, f.problem, dialogue.reply].join(" "),
      );
    const { service = "", surface = "", material = "" } = dialogue.facts;
    guide.hidden =
      window.claraCampaignEnglish ||
      !(
        /isol|entretoit|grenier/i.test(service) ||
        /entretoit|grenier|attic/i.test(surface)
      ) ||
      /mur|sous-sol|wall|basement|flat|plat|cellulose/i.test(
        surface + " " + material,
      ) ||
      !!get("atticMeasureLink");
  }
  new MutationObserver(refresh).observe(get("answers"), { childList: true });
  refresh();
  const preview = document.createElement("button");
  preview.type = "button";
  preview.id = "isrPreview";
  preview.className = "action";
  preview.textContent = "Visiter la maison 3D avec Clara →";
  preview.onclick = () => open(location.hash === "#drain-francais");
  get("renoEntryActions").before(preview);
  function route() {
    preview.hidden = ![
      "#pro/isolation-solution-royal",
      "#maison-isr",
      "#drain-francais",
    ].includes(location.hash);
    const drainage = location.hash === "#drain-francais";
    preview.textContent = drainage
      ? "Voir le drain français en 3D →"
      : "Visiter la maison 3D avec Clara →";
    if (location.hash === "#maison-isr" || drainage) open(drainage);
  }
  window.addEventListener("hashchange", route);
  route();
})();
