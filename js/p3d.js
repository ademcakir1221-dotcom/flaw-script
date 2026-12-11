/* Script çalar, gerçek zamanlı 3B.
   Gövde çelik; yüzde düşmüş bir cihazın izleri (köşelerde darbe, birkaç uzun çizik, vuruk).
   Ekran canlı doku: look'lar, yazılar ve ilerleme çubuğu sayfadaki çalardan okunur.
   Sürükle: çalar döner. Düğmeyi çevir: look değişir. Rakama dokun: o look'a gider. Siyah düğme: durdur/başlat.
   WebGL yoksa sayfa render'lı düz görünümle aynen çalışır. */
import * as THREE from "three";

const F = window.__flaw;
if (F) start();

function start() {
  const probe = document.createElement("canvas");
  if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return;

  /* ölçüler: 1 birim = gövde genişliği; plaka koordinatı (u sağa, v aşağı, sol üst köşeden) */
  const T = 0.1, PH = 1.62, Z0 = T / 2;
  const DC = [0.5, 1.305], KR = 0.19, BC = [0.118, 1.505], BR = 0.051, NUMR = 0.272;
  const PAN = [0.055, 0.055, 0.945, 0.975, 0.046], DSP = [0.077, 0.077, 0.923, 0.953];
  const L = (u, v) => [u - 0.5, PH / 2 - v];
  const SANS = '"Helvetica Neue",Helvetica,Arimo,Arial,sans-serif';
  const IDLE = { x: -0.4, y: 0.42 };

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement;
  cv.className = "p3";
  cv.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
  camera.position.set(0, 0, 6.4);

  /* stüdyo: karanlık oda, birkaç parlak şerit ve tavan softbox'ı; krom bunları yansıtır */
  (function env() {
    const es = new THREE.Scene();
    // oda: tavan açık gri, ufuk koyu, zemin siyah; krom hangi yöne dönerse dönsün bir geçiş görür
    const sg = new THREE.SphereGeometry(12, 48, 24), col = [], pos = sg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 12, x = pos.getX(i) / 12;
      const v = y > 0 ? 0.03 + 0.22 * Math.pow(y, 1.4) * (0.75 + 0.25 * x) : 0.012 + 0.02 * (1 + y); col.push(v, v, v * 1.03); }
    sg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const fall = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
      const r = g.createRadialGradient(128, 110, 10, 128, 128, 128); r.addColorStop(0, "#fff"); r.addColorStop(0.55, "#bbb"); r.addColorStop(1, "#000");
      g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); })();
    const lit = (w, h, x, y, z, k, rz, soft) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), map: soft ? fall : null, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); if (rz) m.rotateZ(rz); es.add(m); return m;
    };
    lit(3.4, 2.6, 6.2, 5.4, 2.4, 2.4, 0.3, true);   // yüzün baktığı yönde yumuşak softbox: yüzde geçişli parlaklık
    lit(0.32, 12, 2.6, 4.8, 6.6, 5, -0.75);          // önde çapraz şerit: krom parlama
    lit(0.5, 8, 7, -0.5, 1.2, 5);                    // sağ kenar
    lit(0.4, 7, -7, 0.5, 1.8, 2.6);                  // sol kenar
    lit(6, 3, -3, 7, -2, 0.8, 0, true);              // arkadan üst
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(es, 0.02).texture;
    pm.dispose();
  })();

  const load = (src, srgb) => { const t = new THREE.TextureLoader().load(src, () => dirty = true); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const faceR = load("img/face-r.webp"), faceC = load("img/face-c.webp", true);
  [faceR, faceC].forEach(t => { t.repeat.set(1, 1 / PH); t.offset.set(0.5, 0.5); });

  const model = new THREE.Group(); scene.add(model);

  /* gövde: köşeleri yuvarlak, kenarı pahlı çelik blok */
  function rr(x, y, w, h, r) {
    const s = new THREE.Shape();
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  const bs = 0.028, bt = 0.026;
  const bodyG = new THREE.ExtrudeGeometry(rr(-0.5 + bs, -PH / 2 + bs, 1 - 2 * bs, PH - 2 * bs, 0.11 - bs),
    { depth: T - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 10, curveSegments: 40 });
  bodyG.translate(0, 0, -(T - 2 * bt) / 2);
  const faceM = new THREE.MeshPhysicalMaterial({ color: 0xd9dce0, metalness: 1, roughness: 1.75, roughnessMap: faceR, map: faceC, envMapIntensity: 1.35 });
  const sideM = new THREE.MeshPhysicalMaterial({ color: 0xcfd2d6, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 });
  const body = new THREE.Mesh(bodyG, [faceM, sideM]); body.userData.k = "body"; model.add(body);

  /* cam panel ve ekran */
  const shapeAt = (x0, y0, x1, y1, r) => { const a = L(x0, y1), b = L(x1, y0); return rr(a[0], a[1], b[0] - a[0], b[1] - a[1], r); };
  const panel = new THREE.Mesh(new THREE.ShapeGeometry(shapeAt(...PAN), 16),
    new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 0.5 }));
  panel.position.z = Z0 + 0.0008; model.add(panel);

  const dw = DSP[2] - DSP[0], dh = DSP[3] - DSP[1], SPX = 760;
  const sc = document.createElement("canvas"); sc.width = Math.round(dw * SPX); sc.height = Math.round(dh * SPX);
  const sx = sc.getContext("2d");
  const screenT = new THREE.CanvasTexture(sc); screenT.colorSpace = THREE.SRGBColorSpace; screenT.anisotropy = 8;
  const dspShape = shapeAt(DSP[0], DSP[1], DSP[2], DSP[3], 0.02);
  const scrG = new THREE.ShapeGeometry(dspShape, 12);
  { // ekran dokusu düzlemin tamamına otursun
    const p = scrG.attributes.position, uv = scrG.attributes.uv, a = L(DSP[0], DSP[3]);
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - a[0]) / dw, (p.getY(i) - a[1]) / dh);
  }
  const screen = new THREE.Mesh(scrG, new THREE.MeshBasicMaterial({ map: screenT, toneMapped: false }));
  screen.position.z = Z0 + 0.0012; model.add(screen);
  const gloss = new THREE.Mesh(scrG, new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.22 }));
  gloss.position.z = Z0 + 0.0016; model.add(gloss);

  /* düğme yuvası, tırtıllı topuz, çentik */
  const ring = new THREE.Mesh(new THREE.RingGeometry(KR - 0.002, 0.214, 96), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.55, metalness: 0.2 }));
  ring.position.set(...L(...DC), Z0 + 0.0005); model.add(ring);
  const knob = new THREE.Group(); knob.position.set(...L(...DC), Z0); knob.userData.k = "knob"; model.add(knob);
  const KH = 0.034;
  function canvasTex(w, h, draw, srgb) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  const knurlT = canvasTex(1024, 16, (g, w, h) => { for (let i = 0; i < 72; i++) { g.fillStyle = i % 2 ? "#2a2b2e" : "#b9bcc1"; g.fillRect(i * w / 72, 0, w / 72 + 1, h) } }, true);
  knurlT.wrapS = THREE.RepeatWrapping;
  const side = new THREE.Mesh(new THREE.CylinderGeometry(KR, KR, KH, 144, 1, true),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: knurlT, metalness: 1, roughness: 0.22 }));
  side.rotation.x = Math.PI / 2; side.position.z = KH / 2; side.userData.k = "knob"; knob.add(side);
  const topT = canvasTex(1024, 1024, (g, w) => {
    const c = w / 2, R = w / 2;
    g.fillStyle = "#8d9096"; g.fillRect(0, 0, w, w);
    for (let r = 2; r < R * 0.76; r += 1.5) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${0.04 + Math.random() * 0.05})`; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = "#1b1c1e"; g.lineWidth = 6; g.beginPath(); g.arc(c, c, R * 0.77, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; g.strokeStyle = "#1d1e21"; g.lineWidth = 7; g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.8, c + Math.sin(a) * R * 0.8); g.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R); g.stroke(); }
  }, true);
  const top = new THREE.Mesh(new THREE.CircleGeometry(KR, 144), new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: topT, metalness: 1, roughness: 0.26, envMapIntensity: 1.1 }));
  top.position.z = KH; top.userData.k = "knob"; knob.add(top);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.045), new THREE.MeshBasicMaterial({ color: 0xeef0f2, toneMapped: false }));
  mark.position.set(0, KR * 0.62, KH + 0.0006); knob.add(mark);

  /* basılı rakamlar */
  const NS = 0.72, ncv = document.createElement("canvas"); ncv.width = ncv.height = 512;
  const nT = new THREE.CanvasTexture(ncv); nT.colorSpace = THREE.SRGBColorSpace; nT.anisotropy = 8;
  const nums = new THREE.Mesh(new THREE.PlaneGeometry(NS, NS), new THREE.MeshBasicMaterial({ map: nT, transparent: true, toneMapped: false, depthWrite: false }));
  nums.position.set(...L(...DC), Z0 + 0.0004); model.add(nums);
  let numOn = -1;
  function drawNums(on) {
    if (on === numOn) return; numOn = on;
    const g = ncv.getContext("2d"), s = 512 / NS; g.clearRect(0, 0, 512, 512);
    g.font = `700 ${Math.round(0.036 * s)}px ${SANS}`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let k = 0; k < 5; k++) {
      const a = k * 72 * Math.PI / 180;
      g.fillStyle = k === on ? "#0b0b0c" : "rgba(22,23,26,.6)";
      g.save(); g.translate(256 + Math.sin(a) * NUMR * s, 256 - Math.cos(a) * NUMR * s); g.scale(1.08, 1);
      g.fillText("0" + (k + 1), 0, 0); g.restore();
    }
    nT.needsUpdate = true;
  }

  /* oynat/durdur düğmesi */
  const btn = new THREE.Group(); btn.position.set(...L(...BC), Z0); model.add(btn);
  const bb = new THREE.Mesh(new THREE.CylinderGeometry(BR, BR, 0.01, 64), new THREE.MeshPhysicalMaterial({ color: 0x0c0c0d, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }));
  bb.rotation.x = Math.PI / 2; bb.position.z = 0.005; bb.userData.k = "btn"; btn.add(bb);
  const icv = document.createElement("canvas"); icv.width = icv.height = 128;
  const iT = new THREE.CanvasTexture(icv); iT.colorSpace = THREE.SRGBColorSpace;
  const icon = new THREE.Mesh(new THREE.PlaneGeometry(BR * 2, BR * 2), new THREE.MeshBasicMaterial({ map: iT, transparent: true, toneMapped: false, depthWrite: false }));
  icon.position.z = 0.0104; btn.add(icon);
  let iconHold = null;
  function drawIcon(hold) {
    if (hold === iconHold) return; iconHold = hold;
    const g = icv.getContext("2d"); g.clearRect(0, 0, 128, 128); g.fillStyle = "rgba(238,240,242,.9)";
    if (hold) { g.beginPath(); g.moveTo(52, 44); g.lineTo(84, 64); g.lineTo(52, 84); g.fill(); }
    else { g.fillRect(48, 44, 11, 40); g.fillRect(69, 44, 11, 40); }
    iT.needsUpdate = true;
  }

  /* fiş: gövdenin alt kenarından çıkar */
  const jack = new THREE.Group(); jack.position.set(0, -PH / 2, 0); model.add(jack);
  const cyl = (r, a, b, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, b - a, 48), mat); m.position.y = -(a + b) / 2; jack.add(m); return m; };
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xe2e4e7, metalness: 1, roughness: 0.08 });
  cyl(0.026, -0.002, 0.016, new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.4 }));
  cyl(0.023, 0.016, 0.098, chrome);
  cyl(0.0145, 0.098, 0.136, new THREE.MeshPhysicalMaterial({ color: 0x9a9ea4, metalness: 1, roughness: 0.14 }));
  const JEND = new THREE.Vector3(0, -PH / 2 - 0.134, 0), JDIR = new THREE.Vector3(0, -PH / 2 - 0.3, 0);

  /* fona düşen yumuşak gölge */
  const shT = canvasTex(256, 256, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, "rgba(0,0,0,.75)"); r.addColorStop(0.55, "rgba(0,0,0,.35)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.6), new THREE.MeshBasicMaterial({ map: shT, transparent: true, depthWrite: false }));
  shadow.position.set(-0.35, -0.55, -1.1); scene.add(shadow);

  /* ekranı çiz: o anki look, eski look'tan geçiş, yazılar ve ilerleme */
  let mp = null, imgs = [], cur = -1, prev = -1, fadeT = 0;
  function cover(img, pos, a) {
    if (!img || !img.complete || !img.naturalWidth) return;
    const W = sc.width, Hh = sc.height - INFO, ir = img.naturalWidth / img.naturalHeight, cr = W / Hh;
    let w, h; const ct = img.classList.contains("ct");
    if (ct ? ir > cr : ir < cr) { w = W; h = W / ir; } else { h = Hh; w = Hh * ir; }
    const p = (pos || "50% 50%").split(" ").map(v => parseFloat(v) / 100);
    sx.globalAlpha = a; sx.drawImage(img, (W - w) * p[0], (Hh - h) * p[1], w, h); sx.globalAlpha = 1;
  }
  const INFO = Math.round(0.2 * SPX);
  function drawScreen(now, prog, k) {
    const W = sc.width, Hh = sc.height;
    sx.fillStyle = "#f8f6f5"; sx.fillRect(0, 0, W, Hh - INFO);
    sx.save(); sx.beginPath(); sx.rect(0, 0, W, Hh - INFO); sx.clip();
    const t = Math.min(1, (now - fadeT) / 350);
    if (prev >= 0 && t < 1) cover(imgs[prev], imgs[prev] && imgs[prev].style.getPropertyValue("--p"), 1);
    cover(imgs[k], imgs[k] && imgs[k].style.getPropertyValue("--p"), prev >= 0 ? t : 1);
    sx.restore();
    const g = sx.createLinearGradient(0, Hh - INFO, 0, Hh); g.addColorStop(0, "#0b0b0c"); g.addColorStop(1, "#050506");
    sx.fillStyle = g; sx.fillRect(0, Hh - INFO, W, INFO);
    const pad = 0.042 * SPX, y0 = Hh - INFO + 0.028 * SPX;
    sx.fillStyle = "#f4f3f0"; sx.font = `700 ${0.07 * SPX}px ${SANS}`; sx.textBaseline = "top";
    sx.save(); sx.translate(pad, y0); sx.scale(1, 1); sx.letterSpacing = "-2px"; sx.fillText("ENDLESS", 0, 0); sx.restore();
    sx.font = `700 ${0.032 * SPX}px ${SANS}`; sx.letterSpacing = "4px";
    sx.fillStyle = "#a3a3a5"; sx.fillText("FLAW WEAR", pad, y0 + 0.082 * SPX);
    const lbl = "LOOK ", nn = "0" + (k + 1); sx.textAlign = "right";
    sx.fillStyle = "#f4f3f0"; sx.fillText(nn, W - pad, y0 + 0.024 * SPX);
    const nw = sx.measureText(nn).width; sx.fillStyle = "#a3a3a5"; sx.fillText(lbl, W - pad - nw, y0 + 0.024 * SPX);
    sx.textAlign = "left"; sx.letterSpacing = "0px";
    const by = Hh - 0.032 * SPX - 3;
    sx.fillStyle = "rgba(255,255,255,.22)"; sx.fillRect(pad, by, W - 2 * pad, 3);
    sx.fillStyle = "#e9ecf0"; sx.fillRect(pad, by, (W - 2 * pad) * prog, 3);
    screenT.needsUpdate = true;
  }

  /* bağlanma: ekrandaki kopyanın çalarına */
  const ro = new ResizeObserver(() => { size(); dirty = true; });
  let vis = false;
  const io = new IntersectionObserver(es => es.forEach(e => { vis = e.isIntersecting; if (vis) kick(); }), { rootMargin: "200px" });
  function attach(m) {
    if (m === mp) return;
    if (mp) { mp.classList.remove("gl"); ro.unobserve(mp); io.unobserve(mp); }
    mp = m; imgs = [...mp.querySelectorAll(".mpi img")]; imgs.forEach(i => { i.loading = "eager"; if (!i.complete) i.addEventListener("load", () => dirty = true, { once: true }); });
    cur = -1; prev = -1; numOn = -1; iconHold = null;
    mo.disconnect(); mo.observe(m, { subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    mp.appendChild(cv); mp.classList.add("gl"); ro.observe(mp); io.observe(mp); size(); dirty = true; kick();
  }
  function size() {
    if (!mp) return;
    const w = mp.clientWidth, h = mp.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    const dv = (mp.dataset.dev0 || mp.dataset.dev).split(",").map(Number);
    if (!mp.dataset.dev0) mp.dataset.dev0 = mp.dataset.dev;
    const fx = (dv[0] + dv[2]) / 2, fy = (dv[1] + dv[3]) / 2, devH = (dv[3] - dv[1]) * h;
    camera.aspect = w / h;
    // gövde, render'daki yerinde ve boyunda dursun
    camera.position.z = 1.78 / (devH / h) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.setViewOffset(w, h, w * (0.5 - fx), h * (0.5 - fy) - h * 0.02, w, h);
    camera.updateProjectionMatrix();
  }

  /* sürükleme */
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let rot = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, mode = null, last = null, downAt = null, knobTouch = 0;
  function hit(e) {
    const r = cv.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1));
    rc.setFromCamera(ndc, camera);
    const h = rc.intersectObjects([body, side, top, bb, panel, screen], false)[0];
    if (!h) return null;
    const p = model.worldToLocal(h.point.clone());
    return { k: h.object.userData.k || "body", u: p.x + 0.5, v: PH / 2 - p.y, z: p.z };
  }
  // düğme düzleminde açı: imleç ışını topuz üst düzlemini keser
  const plane = new THREE.Plane(), tmp = new THREE.Vector3();
  function knobAng(e) {
    const r = cv.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1));
    rc.setFromCamera(ndc, camera);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(model.quaternion), o = knob.localToWorld(new THREE.Vector3(0, 0, KH));
    plane.setFromNormalAndCoplanarPoint(n, o);
    if (!rc.ray.intersectPlane(plane, tmp)) return null;
    const p = model.worldToLocal(tmp.clone());
    return Math.atan2((PH / 2 - p.y) - DC[1], (p.x + 0.5) - DC[0]) * 180 / Math.PI;
  }
  cv.addEventListener("pointerdown", e => {
    if (e.button || !mp) return;
    const h = hit(e); downAt = { x: e.clientX, y: e.clientY, h };
    if (h && h.k === "knob") { const a = knobAng(e); if (a != null) { mode = "knob"; knobTouch = a; mp.api.start(a); } }
    else mode = "rot";
    last = { x: e.clientX, y: e.clientY, t: performance.now() };
    cv.classList.add("dr"); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    if (e.pointerType !== "touch") e.preventDefault();
    kick();
  });
  cv.addEventListener("pointermove", e => {
    if (!mode) { if (e.pointerType === "mouse") { const h = hit(e); cv.style.cursor = h && (h.k === "knob" || h.k === "btn") ? "pointer" : ""; } return; }
    const dx = e.clientX - last.x, dy = e.clientY - last.y, now = performance.now(), dt = Math.max(8, now - last.t);
    if (mode === "knob") {
      // telefonda dikey hareket sayfayı kaydırır; düğme yatay sürüklemeyle döner
      if (e.pointerType === "touch") { knobTouch += dx * 1.2; mp.api.move(knobTouch); }
      else { const a = knobAng(e); if (a != null) mp.api.move(a); }
    }
    else { rot.y = clamp(rot.y + dx * 0.008, -0.95, 0.75); rot.x = clamp(rot.x + dy * 0.006, -0.45, 0.6); vel = { x: dy * 0.006 / dt * 16, y: dx * 0.008 / dt * 16 }; }
    last = { x: e.clientX, y: e.clientY, t: now }; kick();
  });
  function up(e) {
    if (!mode) return;
    const moved = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6;
    if (mode === "knob") mp.api.end();
    else if (!moved && downAt && downAt.h) click(downAt.h);
    if (!(moved && mode === "rot")) vel = { x: 0, y: 0 };
    mode = null; downAt = null; cv.classList.remove("dr"); kick();
  }
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", e => { if (mode === "knob") mp.api.end(); mode = null; cv.classList.remove("dr"); });
  function click(h) {
    if (h.k === "btn") return mp.api.toggle();
    // rakamlar: en yakın rakamın yanında mı
    for (let k = 0; k < 5; k++) {
      const a = k * 72 * Math.PI / 180, nu = DC[0] + Math.sin(a) * NUMR, nv = DC[1] - Math.cos(a) * NUMR;
      if (Math.hypot(h.u - nu, h.v - nv) < 0.06) return mp.api.pick(k);
    }
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* kabloyu fişe bağla: fişin ve gövdenin ekrandaki yerini çaların data-* alanlarına yaz, yolu yeniden çiz */
  const pv = new THREE.Vector3();
  function proj(v) { pv.copy(v).applyMatrix4(model.matrixWorld).project(camera); return [(pv.x + 1) / 2, (1 - pv.y) / 2]; }
  let lastKey = "";
  function sync() {
    const j = proj(JEND), d = proj(JDIR), pts = [];
    [[-0.5, PH / 2], [0.5, PH / 2], [0.5, -PH / 2], [-0.5, -PH / 2]].forEach(([x, y]) => [-T / 2, T / 2].forEach(z => pts.push(proj(new THREE.Vector3(x, y, z)))));
    pts.push(j);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const f = v => v.toFixed(4);
    const key = f(j[0]) + f(j[1]);
    if (key === lastKey) return;
    lastKey = key;
    mp.dataset.jack = f(j[0]) + "," + f(j[1]); mp.dataset.jdir = f(d[0]) + "," + f(d[1]);
    mp.dataset.dev = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(f).join(",");
    const lp = mp.closest(".lp"); if (lp) F.route(lp);
  }

  /* döngü */
  let dirty = true, raf = 0, still = 0;
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (!mp || !vis) return;
    const k = mp.api.idx();
    if (k !== cur) { prev = cur; cur = k; fadeT = now; dirty = true; }
    const bar = mp.querySelector(".mpb i"), m = getComputedStyle(bar).transform, prog = m && m !== "none" ? parseFloat(m.split("(")[1]) : 0;
    drawNums(k); drawIcon(mp.classList.contains("hold"));
    drawScreen(now, isNaN(prog) ? 0 : prog, k);
    knob.rotation.z = -THREE.MathUtils.degToRad(mp.api.ang());
    if (!mode && (Math.abs(vel.x) > 1e-4 || Math.abs(vel.y) > 1e-4) && !F.calm) {
      rot.x = clamp(rot.x + vel.x, -0.45, 0.6); rot.y = clamp(rot.y + vel.y, -0.95, 0.75); vel.x *= 0.9; vel.y *= 0.9;
    }
    model.rotation.set(IDLE.x + rot.x, IDLE.y + rot.y, 0);
    model.updateMatrixWorld();
    renderer.render(scene, camera);
    sync();
    // ekran canlı (ilerleme çubuğu, geçiş) olduğu sürece çiz; sonra dur
    const running = mp.classList.contains("run") && !mp.classList.contains("hold");
    if (running || mode || now - fadeT < 400 || Math.abs(vel.x) + Math.abs(vel.y) > 1e-4) kick();
  }

  // ekranın ortasına en yakın çalar tuvali alır (sonsuz akışta her kopyada bir çalar var)
  function pick() {
    let best = null, bd = 1e9; const c = innerHeight / 2;
    document.querySelectorAll(".mp").forEach(m => { if (!m.api) return; const r = m.getBoundingClientRect(); const d = Math.abs((r.top + r.bottom) / 2 - c); if (d < bd) { bd = d; best = m; } });
    if (best) attach(best);
  }
  let pend = false;
  addEventListener("scroll", () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; pick(); }); }, { passive: true });
  const mo = new MutationObserver(() => kick());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { numOn = -1; kick(); });
  pick();
}
