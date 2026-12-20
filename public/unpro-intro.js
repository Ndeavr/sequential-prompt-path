(() => {
  const path = location.pathname.replace(/\/$/, '') || '/';
  const bubbles = path === '/reno-bulles' || path === '/reno-bulles/index.html';
  const landing = [
    '/', '/conversation', '/entrepreneurs', '/entrepreneur', '/entrepreneurs/pages-ia',
    '/pim', '/go', '/aipp-check', '/scan-ia', '/radon', '/activation-ia',
    '/courtiers', '/condo', '/gestion-copropriete-quebec', '/logiciel-copropriete-quebec',
    '/loi-16-copropriete', '/syndicat-copropriete-autogestion', '/attestation-copropriete',
    '/verifier', '/verifier-entrepreneur', '/pro/review-intelligence'
  ].includes(path) || /^\/(?:services|ia|c|pro\/demande)\//.test(path);
  if (!bubbles && !landing) return;
  if (window.top !== window || location.hash || !document.body ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const key = "unpro:intro:seen";
    const today = new Intl.DateTimeFormat("fr-CA", {
      timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch { return; }


  const veil = document.createElement("div");
  veil.id = "unpro-intro";
  veil.setAttribute("aria-hidden", "true");
  veil.style.cssText = "position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:radial-gradient(circle,#061743,#010510 62%,#000);overflow:hidden";
  veil.innerHTML = `<svg style="width:min(68vmin,390px);overflow:visible" viewBox="0 0 144 154">
    <defs><linearGradient id="unpro-sheen" x2=".35" y2="1"><stop stop-color="#429aff"/><stop offset=".48" stop-color="#065cff"/><stop offset="1" stop-color="#004cff"/></linearGradient></defs>
    <path d="M14 102V59Q14 56 17 54L67 18Q70 16 73 18L122 54Q125 56 125 59V137L94 116H28Q14 116 14 102Z" fill="none" stroke="url(#unpro-sheen)" stroke-width="14" stroke-linejoin="round" style="filter:drop-shadow(0 0 5px #005aff88)"/>
  </svg>`;
  document.body.append(veil);
  let ctx, played = false;
  function dismiss() {
    window.removeEventListener("pagehide", dismiss);
    veil.remove();
    document.removeEventListener("keydown", dismiss);
    if (ctx && ctx.state !== "closed" && !played) ctx.close();
  }
  const spinMs = 1450;
  const holdMs = 650;
  const fadeMs = 1550;
  const readyLimitMs = 3000;
  setTimeout(dismiss, readyLimitMs + fadeMs + 300);
  document.addEventListener("keydown", dismiss);
  veil.onclick = () => {
    unlock();
    chime();
    dismiss();
  };
  window.addEventListener("pagehide", dismiss, { once: true });
  function unlock() {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {}
  }
  veil.onpointerdown = unlock;
  unlock();
  const logo = veil.firstChild;
  logo.animate([
    {transform:"rotate(-205deg) scale(.08)",opacity:0},
    {transform:"rotate(6deg) scale(1.045)",opacity:1,offset:.76},
    {transform:"none",opacity:1}
  ],{duration:spinMs,easing:"cubic-bezier(.25,.62,.34,1)"});
  for (let i=0;i<9;i++) {
    const spark = document.createElement("div");
    spark.style.cssText = "position:absolute;width:min(105vmin,610px);aspect-ratio:1;border-radius:50%;background:conic-gradient(transparent 75%,#006aff55 94%,#a3eeff 99%,transparent);mask:radial-gradient(closest-side,transparent 98%,black 99%);pointer-events:none";
    veil.append(spark);
    spark.animate([0,.36,1].map((t,j)=>({
      opacity:[0,.85,0][j],
      transform:"rotate("+(i*137+355*t)+"deg) scale("+((1.55-i*.05)*(1-t)+.09)+")"
    })),{duration:1100,delay:i*42,easing:"ease-out",fill:"both"});
  }
  const deadline = performance.now() + readyLimitMs;
  function reveal() {
    if (!veil.isConnected) return;
    const ready = bubbles ? !document.body.classList.contains('orbit-boot')
      : document.querySelector('#root :is(main,h1,button,input,iframe)');
    if (!ready && performance.now() < deadline) {
      requestAnimationFrame(reveal);
      return;
    }
    // Avoid passing taps to controls while the page is still mostly hidden.
    setTimeout(() => { veil.style.pointerEvents = "none"; }, fadeMs / 2);
    const fade = { duration: fadeMs, easing: "cubic-bezier(.37,0,.63,1)", fill: "forwards" };
    logo.animate([{transform:"none"},{transform:"scale(1.14)"}], fade);
    veil.animate([{opacity:1},{opacity:0}],fade).onfinish=dismiss;
    chime();
  }
  function chime() {
    if (played || !ctx || ctx.state === "closed" || document.hidden) return;
    if (ctx.state !== "running" && !navigator.userActivation?.isActive) return;
    played = true;
    [784,1174.66,1568,1975.53].forEach((hz,i)=>{
      const tone=ctx.createOscillator(), gain=ctx.createGain();
      const t=ctx.currentTime+i*.065;
      tone.frequency.value=hz;
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(.045/(1+i*.42),t+.014);
      gain.gain.exponentialRampToValueAtTime(.00001,t+.95);
      tone.connect(gain).connect(ctx.destination);
      tone.start(t);
      tone.stop(t+1);
    });
    setTimeout(()=>ctx.close(),1400);
  }
  setTimeout(reveal, spinMs + holdMs);
})();
