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
      200 + 21 * (a * x - b * z),
      171 + lift * 17 + 21 * (sin * (b * x + a * z) - cos * y),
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
    const grass = c.createLinearGradient(70, 95, 260, 257);
    grass.addColorStop(0, thermal ? "#132540" : "#355a4c");
    grass.addColorStop(1, thermal ? "#253a59" : "#92a866");
    deck(-0.38, -6.9, 6.9, -5.8, 6.1, "#1e3039");
    c.restore();
    front(6.1, -6.9, 6.9, -0.38, 0, "#534c3b");
    side(6.9, -5.8, 6.1, -0.38, 0, "#383f39");
    deck(0, -6.9, 6.9, -5.8, 6.1, grass);
    for (let k = 0; k < 9; k++)
      deck(0.002, -6.9 + k * 1.55, -6.15 + k * 1.55, -5.8, 6.1, "#daeaaa0e");
    deck(0.01, -3.79, -0.56, 2.5, 6.1, "#bcc1b6");
    deck(0.02, -3.68, -0.68, 2.5, 6.1, "#58626b");
    for (let z = 3; z < 6; z += 0.52)
      deck(0.02, -0.43, 0.66, z, z + 0.45, "#c3c5b9");
    function shadow(x, z, r) {
      const [u, v] = project([x, 0, z]);
      c.save();
      c.translate(u, v);
      c.scale(1, 0.39);
      const shade = c.createRadialGradient(0, 0, 0, 0, 0, r);
      shade.addColorStop(0, "#071c28ac");
      shade.addColorStop(1, "#08162600");
      c.fillStyle = shade;
      c.fillRect(-r, -r, 2 * r, 2 * r);
      c.restore();
    }
    // Stable branch positions in world space. Needles get cool shadows and sunlit tips.
    function pine(x, z, h) {
      shadow(x, z, h * 6);
      line("#49372d", h * 0.83, [x, 0, z], [x, h * 0.9, z]);
      for (let k = 0; k < 9; k++) {
        const y = h * (0.18 + 0.085 * k),
          r = h * (0.205 - 0.018 * k);
        const top = [x, y + h * 0.28, z];
        const ring = Array.from({ length: 16 }, (_, n) => {
          const t = (n * Math.PI) / 8 + k * 0.81;
          const radius = r * (1 + 0.13 * Math.cos(n * 13.8 + k));
          return [
            x + radius * Math.cos(t),
            y + 0.08 * Math.sin(n * 4 + k),
            z + radius * Math.sin(t),
          ];
        });
        for (let n = 0; n < 16; n++) {
          const p = ring[n],
            q = ring[(n + 1) % 16];
          if (project(p)[0] < project(q)[0]) continue;
          const light =
            25 +
            k * 1.7 +
            9 * Math.sin((n * Math.PI) / 8 + k * 0.81) +
            4 * Math.sin(n * 12);
          face(
            thermal
              ? "hsl(204 37% " + light * 0.66 + "%)"
              : "hsl(154 34% " + light + "%)",
            p,
            q,
            top,
          );
        }
      }
    }
    shadow(0.6, 1.8, 100);
    pine(-5.7, -3.9, 4.6);
    pine(-5.85, -1.4, 3.25);
    pine(2.9, -4.65, 4.65);
    pine(5.25, -4.32, 5.6);
    pine(5.89, -2.35, 3.42);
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
    pine(-5.64, 4.1, 2.7);
    for (const x of [1.45, 2.28, 3.11, 3.91]) pine(x, 3.65, 0.94);
    pine(5.83, 2.65, 2.04);
    if (thermal) {
      const base = document.createElement("canvas");
      base.width = w;
      base.height = canvas.height;
      base.getContext("2d").drawImage(canvas, 0, 0);
      flow = (now) => {
        c.clearRect(0,0,400,288);
        c.drawImage(base, 0, 0, 400, 288);
        c.save();
        c.globalCompositeOperation = "screen";
        for (let i = 0; i < 9; i++) {
          const x = -3.35 + i * 0.83,
            z = 2.72 - 0.4 * Math.cos(i * 4);
          const t = reduced.matches ? 0.56 : (now / 1750 + i * 0.37) % 1;
          const height = 4.86 - layer * 3.31;
          const point = (u) => [
            x + 0.15 * Math.sin(8 * u + i * 3),
            top + u * height,
            z + 0.16 * Math.cos(i + u * 6),
          ];
          c.globalAlpha = heat * (1 - 0.79 * layer) * Math.sin(Math.PI * t);
          for (let n = 0; n < 12; n++) {
            const u = t - 0.015 * n;
            if (u < 0.015) break;
            line(
              "rgba(255,141,42," + (0.94 - n * 0.073) + ")",
              2.6 - n * 0.16,
              point(u),
              point(u - 0.015),
            );
          }
          glow(point(t), 9, "#ff9425");
          glow(point(t), 3, "#ffec9a");
        }
        c.restore();
      };
      flow(performance.now());
    } else flow = null;
  }
  let flow = null,
    last = 0;
  function stream(now) {
    if (!flow || reduced.matches) return;
    if (now - last >= 40) {
      flow(now);
      last = now;
    }
    frame = requestAnimationFrame(stream);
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
      else if (mode > 1 && !reduced.matches)
        frame = requestAnimationFrame(stream);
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
