// Orthographic model in metres. Front is +Z, right is +X. Keep the camera in
// that quadrant so the opaque wall, deck, truss and roof layers stay ordered.
export function house(canvas) {
  const c = canvas.getContext("2d");
  if (!c) return null;
  let yaw = 0.58,
    lift = 0,
    heat = 0,
    layer = 0,
    frame = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function draw() {
    const d = Math.min(window.devicePixelRatio || 1, 2),
      w = Math.round(canvas.clientWidth * d);
    if (!w) return;
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = Math.round(w * 0.72);
    }
    c.setTransform(w / 400, 0, 0, canvas.height / 288, 0, 0);
    c.clearRect(0, 0, 400, 288);
    const a = Math.cos(yaw),
      b = Math.sin(yaw),
      sin = 0.44,
      cos = Math.sqrt(1 - sin * sin);
    const project = ([x, y, z]) => [
      200 + 24 * (a * x - b * z),
      191 + lift * 15 + 24 * (sin * (b * x + a * z) - cos * y),
    ];
    function path(points) {
      c.beginPath();
      points.forEach((p, i) => {
        const [x, y] = project(p);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
    }
    function face(color, ...points) {
      path(points);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.lineWidth = 0.55;
      c.strokeStyle = color;
      c.stroke();
    }
    function line(color, width, ...points) {
      path(points);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    function deck(y, x, X, z, Z, color) {
      face(color, [x, y, z], [X, y, z], [X, y, Z], [x, y, Z]);
    }
    function front(z, x, X, y, Y, color) {
      face(color, [x, y, z], [X, y, z], [X, Y, z], [x, Y, z]);
    }
    function side(x, z, Z, y, Y, color) {
      face(color, [x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z]);
    }
    function glow(p, r, color) {
      const [x, y] = project(p),
        g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    const glass = c.createLinearGradient(0, 130, 0, 245);
    glass.addColorStop(0, "#4e8095");
    glass.addColorStop(0.53, "#213c50");
    glass.addColorStop(1, "#f8b76b");
    const thermal = heat > 0.02;
    const warm = layer > 0.55 ? "#4c99cd" : "#ff7547";
    const wood = thermal ? "#203876" : "#c18352";
    c.save();
    c.shadowBlur = (16 * w) / 400;
    c.shadowColor = "#020c1f99";
    c.shadowOffsetY = 7;
    deck(-0.15, -4.8, 4.8, -3.8, 3.8, "#415871");
    c.restore();
    deck(0, -4.8, 4.8, -3.8, 3.8, thermal ? "#162854" : "#adbfcb");
    deck(0.01, -3.65, -0.75, 2.5, 3.8, "#697c8d");
    deck(0.02, -0.43, 0.66, 2.5, 3.8, "#748b99");
    // Siding and concrete plinth
    front(3, -4, 4, 0, 3, thermal ? "#375bac" : "#e2dbca");
    side(4, -3, 3, 0, 3, thermal ? "#20387a" : "#9dabae");
    for (let y = 0.35; y < 3; y += 0.19)
      line("#0a22352b", 0.7, [-4, y, 3], [4, y, 3], [4, y, -3]);
    front(3, -4, 4, 0, 0.24, "#445568");
    side(4, -3, 3, 0, 0.24, "#243646");
    front(3, -3.8, -0.62, 0, 2.52, "#152231");
    front(3, -3.68, -0.74, 0.04, 2.41, "#415366");
    for (let i = 1; i < 6; i++)
      line("#182738", 1, [-3.68, i * 0.39, 3], [-0.74, i * 0.39, 3]);
    for (let i = 0; i < 4; i++)
      front(3, -3.52 + i * 0.68, -2.96 + i * 0.68, 1.67, 1.88, glass);
    front(3, -0.49, 0.8, 0, 2.8, wood);
    for (let x = -0.45; x < 0.8; x += 0.11)
      line("#151b2b45", 0.8, [x, 0, 3], [x, 2.8, 3]);
    front(3, -0.27, 0.59, 0.09, 2.36, "#142435");
    front(3, -0.15, 0.47, 0.84, 2.23, glass);
    line("#ecd19a", 1.7, [0.48, 1, 3], [0.48, 1.35, 3]);
    for (const z of [-2.46, 0.25]) {
      side(4, z, z + 1.82, 0.65, 2.5, "#162537");
      side(4, z + 0.12, z + 1.7, 0.77, 2.38, thermal ? "#a2599e" : glass);
      line("#192c39", 2, [4, 0.77, z + 0.91], [4, 2.38, z + 0.91]);
    }
    front(3, 1.03, 3.7, 0.54, 2.5, "#122333");
    front(3, 1.16, 3.57, 0.66, 2.37, thermal ? "#a2599e" : glass);
    for (const x of [1.95, 2.77])
      line("#142332", 2, [x, 0.66, 3], [x, 2.37, 3]);
    deck(0.14, -0.52, 0.84, 3, 3.49, "#536677");
    deck(0.08, -0.62, 0.94, 3.49, 3.7, "#8295a1");
    // Joists, insulation and a continuous layer over the joists.
    deck(3, -4, 4, -3, 3, "#312a31");
    const top = 3.09 + layer * 0.31;
    for (let i = 0; i < 12; i++) {
      const x = -4 + (i * 2) / 3;
      deck(3.14, x, x + 0.07, -3, 3, wood);
      deck(top, x + 0.07, x + 0.66, -3, 3, thermal ? warm : "#efab9d");
    }
    if (layer > 0.01) {
      front(3, -4, 4, 3, top, "#ce827f");
      side(4, -3, 3, 3, top, "#a66d78");
      deck(top, -4, 4, -3, 3, thermal ? warm : "#ffcbc1");
      for (let i = 0; i < 450; i++) {
        const x = (((i * 37) % 449) / 449) * 7.85 - 3.96,
          z = (((i * i * 23) % 457) / 457) * 5.94 - 2.97;
        line("#ffffff50", 0.85, [x, top, z], [x + 0.08, top, z]);
      }
    }
    if (thermal) {
      c.save();
      c.globalAlpha = heat;
      c.globalCompositeOperation = "screen";
      for (let i = -3; i <= 3; i++) {
        glow(
          [i, top, 1.2 * Math.sin(i * 7)],
          34,
          layer > 0.55 ? "#097bea" : "#ff4824",
        );
        if (layer < 0.55) glow([i, top, 1.2 * Math.sin(i * 7)], 15, "#ffce33");
      }
      c.restore();
    }
    // Detached trusses stay rigid relative to the pitched roof.
    const eave = 3.15 + lift * 2.78,
      peak = eave + 1.87;
    for (let x = -3.96; x <= 4; x += 1.32) {
      line(wood, 2, [x, eave, -3], [x, peak, 0], [x, eave, 3], [x, eave, -3]);
      line(
        wood,
        1.4,
        [x, eave + 0.94, -1.5],
        [x, eave, 0],
        [x, eave + 0.94, 1.5],
      );
    }
    face(
      thermal ? "#253b7d" : "#9faaa9",
      [4, eave, -3],
      [4, peak, 0],
      [4, eave, 3],
    );
    const roof = c.createLinearGradient(0, 22, 0, 180);
    roof.addColorStop(0, thermal ? "#173273" : "#52677e");
    roof.addColorStop(1, thermal ? "#354faf" : "#1b2938");
    for (const sign of [-1, 1]) {
      const edge = 3.32 * sign;
      face(
        roof,
        [-4.27, peak, 0],
        [4.27, peak, 0],
        [4.27, eave, edge],
        [-4.27, eave, edge],
      );
      for (let i = 1; i <= 14; i++) {
        const y = peak - (i * 1.87) / 14,
          z = (edge * i) / 14;
        line("#04122675", 0.75, [-4.27, y, z], [4.27, y, z]);
        for (let j = -4 + (i % 2) * 0.28; j < 4.26; j += 0.56)
          line("#06121c40", 0.55, [j, y, z], [j, y + 1.87 / 14, z - edge / 14]);
      }
      line("#c2d0d9", 2, [4.27, eave, edge], [4.27, peak, 0]);
    }
    line("#899daa", 2, [-4.27, peak, 0], [4.27, peak, 0]);
    line("#111f31", 4, [-4.27, eave, 3.32], [4.27, eave, 3.32]);
    if (thermal) {
      c.save();
      c.globalAlpha = heat * (1 - layer);
      c.globalCompositeOperation = "screen";
      for (const x of [-2.6, -0.35, 2.35]) {
        const z = 2.55;
        glow([x, eave + 0.42, z], 28, "#ff572e");
        glow([x, eave + 0.42, z], 12, "#ffe361");
      }
      c.restore();
    }
  }
  function show(mode) {
    cancelAnimationFrame(frame);
    const from = [lift, heat, layer],
      to = [+(mode !== 0), +(mode > 1), +(mode === 3)];
    const start = performance.now();
    function tick(now) {
      const p = reduced.matches ? 1 : Math.min(1, (now - start) / 850);
      const t = p * p * (3 - 2 * p);
      [lift, heat, layer] = from.map((v, i) => v + (to[i] - v) * t);
      draw();
      if (p < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  let grab = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    grab = [e.clientX, yaw];
  };
  canvas.onpointermove = (e) => {
    if (grab) {
      yaw = Math.max(
        0.12,
        Math.min(1.39, grab[1] + (e.clientX - grab[0]) * 0.008),
      );
      draw();
    }
  };
  canvas.onlostpointercapture = () => {
    grab = null;
  };
  canvas.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      yaw = Math.max(
        0.12,
        Math.min(1.39, yaw + (e.key === "ArrowLeft" ? -0.12 : 0.12)),
      );
      draw();
    }
  };
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  return {
    show,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
  };
}
