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
 <div class="claraCopy"><strong>✦ &nbsp; Clara</strong><p aria-live="polite"></p></div>
 <button id="tourNext">Soulever le toit ↑</button>
 <a href="/subventions/renoclimat#isr">Calculer mon isolation →</a>`;
  document.body.append(tour);
  const buttons = [...tour.querySelectorAll(".modes button")];
  const lines = [
    "Je vous montre où la chaleur peut s’échapper en hiver. Soulevez le toit pour découvrir l’entretoit.",
    "La couche rose représente l’isolant au-dessus du plafond. Regardons ce qui peut se passer si cette couche est trop mince.",
    "Dans cet exemple, les zones chaudes du toit indiquent des pertes de chaleur possibles. Comparez avec une couche continue d’isolant.",
    "Le toit paraît plus froid, car davantage de chaleur reste dans la maison. Calculons ce qu’il faudrait ajouter chez vous.",
  ];
  const actions = [
    "Soulever le toit ↑",
    "Voir la simulation thermique",
    "Comparer après isolation",
    "Revoir la maison",
  ];
  let mode = 0,
    model,
    paused,
    wasSpoken;
  const next = tour.querySelector("#tourNext");
  function select(index) {
    mode = index;
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === mode)),
    );
    tour.querySelector(".claraCopy p").textContent = lines[mode];
    tour.querySelector(".hint").textContent =
      mode < 2
        ? "Glissez pour tourner · Simulation illustrative"
        : "Simulation thermique · Aucune mesure réelle";
    next.textContent = actions[mode];
    tour.dataset.mode = String(mode);
    model?.show(mode);
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  next.onclick = () => select((mode + 1) % 4);
  tour.querySelector("#tourClose").onclick = () => tour.close();
  tour.onclose = () => {
    model?.dispose();
    model = null;
    window.setClaraVoicePaused?.(paused, false);
    spoken = wasSpoken;
  };
  async function open() {
    if (tour.open) return;
    paused = window.claraVoicePaused;
    wasSpoken = spoken;
    window.cancelClaraIntro?.();
    window.setClaraVoicePaused?.(true, false);
    tour.showModal();
    select(0);
    tour.scrollTop = 0;
    try {
      const { house } = await import("./attic-house.js");
      if (!tour.open) return;
      model = house(tour.querySelector("canvas"));
      if (!model) throw Error("canvas");
      select(mode);
    } catch {
      tour.querySelector("canvas").hidden = true;
      tour.querySelector(".modes").hidden = true;
      next.hidden = true;
      tour.querySelector(".hint").textContent = "Vue 3D indisponible";
      tour.querySelector(".claraCopy p").textContent =
        "Vous pouvez mesurer votre entretoit dans le calculateur.";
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
  function refresh() {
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
  preview.onclick = open;
  get("renoEntryActions").before(preview);
  function route() {
    preview.hidden = !["#pro/isolation-solution-royal", "#maison-isr"].includes(
      location.hash,
    );
    if (location.hash === "#maison-isr") open();
  }
  window.addEventListener("hashchange", route);
  route();
})();
