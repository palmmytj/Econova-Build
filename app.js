// ECO NOVA Build — 3D editor (three.js r128). Plan coords: x→right, y→up (north); three: X=x, Y=z(height), Z=-y
(function () {
  const LIB = window.BLIB, G = LIB.geo, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = v => Math.round(v * 100) / 100;
  let S = blank(), seq = 1, sel = null, tool = 'sel', eqKey = 'wc', sysKey = 'cw', wallKey = 'iso100', roomKey = 'gen';
  const multi = new Set(), isS = id => id === sel || multi.has(id), picked = () => S.items.filter(i => isS(i.id)); // เลือกหลายชิ้น
  let draft = [], undo = [], redo = [], cutWalls = false, xray = true, showLabels = true, onChange = () => {};

  function blank() { return { v: 1, name: 'โปรเจกต์ใหม่', kind: 'building', site: { L: 20, W: 12, H: 4, grid: 0.5 }, items: [] }; }
  const nid = p => { let id; do { id = p + (seq++); } while (S.items.some(i => i.id === id) || S.fl && S.fl.st.some(f => f && f.items.some(i => i.id === id))); return id; };

  // ---------- three setup ----------
  const cv = $('cv'), host = cv.parentElement;
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe4ebe8);
  const persp = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 2000);
  let cam = persp;
  let ctl = new THREE.OrbitControls(cam, cv); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.495;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8b9a93, 0.95); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.5); sun.position.set(-40, 60, 30); scene.add(sun);
  const world = new THREE.Group(); scene.add(world);
  const helpers = new THREE.Group(); scene.add(helpers);
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const P3 = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
  const mats = {};
  const U = { lxT: { value: null }, lxB: { value: new THREE.Vector4(0, 0, 1, 1) }, lxG: { value: 0 } }; { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; U.lxT.value = t; }
  // แสงจากตารางลักซ์: ทุกพื้นผิวอ่านความสว่างของจุดข้างหน้าผิวนั้น (กำแพงจึงบังแสงถูกต้องและใส่โคมได้ไม่จำกัด)
  const lit = m => { m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWp;varying vec3 vWn;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;vWn=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = 'varying vec3 vWp;varying vec3 vWn;uniform sampler2D lxT;uniform vec4 lxB;uniform float lxG;\n' + sh.fragmentShader.replace('#include <envmap_fragment>', '#include <envmap_fragment>\nif(lxG>0.){vec2 q=(vec2(vWp.x+vWn.x*.22,-vWp.z-vWn.z*.22)-lxB.xy)/lxB.zw;float L=texture2D(lxT,clamp(q,0.,1.)).r*1.2;float k=vWn.y>.5?1.:vWn.y<-.5?.45:.72+.12*vWn.x;outgoingLight+=diffuseColor.rgb*vec3(1.,.97,.9)*L*k*lxG;}'); }; return m; };
  const RL = window.BREAL.init({ R, scene, U, hemi, sun, mats, size: () => size() });
  const mat = (c, a = 1, srf) => { if (RL.on) return RL.mat(c, a, srf); const k = c + '_' + a; return mats[k] || (mats[k] = lit(new THREE.MeshLambertMaterial({ color: c, transparent: a < 1, opacity: a, depthWrite: a >= .99 }))); };
  // สถานะงาน: ของเดิม = เทา, รื้อถอน = แดงโปร่ง
  const stMat = (it, c, a = 1, srf) => it.st === 'exist' ? RL.on && srf !== undefined ? mat(new THREE.Color(c).lerp(GREY, .35).getHex(), a, srf) : mat(0x9aa39f, Math.min(a, .75)) : it.st === 'demo' ? mat(0xdc2626, .35) : mat(c, a, srf);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfff4c9 }), fx = { U, scene, glow: null, after: null, RL };
  const selMat = lit(new THREE.MeshLambertMaterial({ color: 0xff2d7a, emissive: 0x550022 }));

  function boxMesh(x0, y0, z0, x1, y1, z1, m) {
    const g = new THREE.BoxGeometry(Math.max(.005, Math.abs(x1 - x0)), Math.max(.005, Math.abs(z1 - z0)), Math.max(.005, Math.abs(y1 - y0)));
    const me = new THREE.Mesh(g, m); me.position.copy(P3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); return me;
  }

  // ---------- หลายชั้น ----------
  // S.items = ชั้นที่กำลังแก้ (พิกัด z นับจากพื้นชั้นนั้น) · ชั้นอื่นเก็บใน S.fl.st ทุกเครื่องมือจึงทำงานทีละชั้นได้เหมือนเดิม
  let viewAll = false; const oth = new Map();
  const FL = {
    n: () => S.fl ? S.fl.h.length : 1, cur: () => S.fl ? S.fl.cur : 0, base: i => S.fl ? S.fl.h.slice(0, i).reduce((a, b) => a + b, 0) : 0, top: () => S.fl ? S.fl.h.reduce((a, b) => a + b, 0) : S.site.H, name: i => S.fl && S.fl.name && S.fl.name[i] || `ชั้น ${i + 1}`,
    swap(i) { const f = S.fl; if (!f || i === f.cur || !f.st[i]) return; f.h[f.cur] = S.site.H; f.st[f.cur] = { items: S.items, elec: S.elec, water: S.water }; const n = f.st[i]; f.st[i] = null; f.cur = i; S.items = n.items; for (const k of ['elec', 'water']) if (n[k]) S[k] = n[k]; else delete S[k]; S.site.H = f.h[i]; },
    each(fn) { if (!S.fl) return [fn(0)]; const c = S.fl.cur, o = []; try { for (let i = 0; i < S.fl.h.length; i++) { FL.swap(i); o.push(fn(i)); } } finally { FL.swap(c); } return o; },
    async eachA(fn) { if (!S.fl) return [await fn(0)]; const c = S.fl.cur, o = []; try { for (let i = 0; i < S.fl.h.length; i++) { FL.swap(i); o.push(await fn(i)); } } finally { FL.swap(c); } return o; },
    whole: () => S.fl ? { ...S, items: FL.each(() => S.items).flat().filter(i => i.k !== 'rispw' && i.k !== 'rswc'), site: { ...S.site, H: FL.top() } } : S,
    go(i) { if (!S.fl || i < 0 || i >= FL.n()) return; const d = FL.base(i) - FL.base(S.fl.cur), al = viewAll; sel = null; multi.clear(); hidZ.clear(); draft = []; viewAll = false; FL.swap(i); if (cam !== ortho && !al) { cam.position.y -= 0; } rebuild(); props(); return d; },
    all(v) { viewAll = !!v && !!S.fl; sel = null; multi.clear(); draft = []; if (viewAll) hidZ.clear(); rebuild(); props(); }, isAll: () => viewAll,
    // เพิ่มชั้นบนสุด: คัดลอกผนังนอก เสา และบันไดของชั้นบนสุดเดิม
    add(h) { commit(); if (!S.fl) S.fl = { cur: 0, h: [S.site.H], st: [null], roof: 1 }; FL.swap(FL.n() - 1); const src = S.items, m = new Map(), out = [], cp = i => { const q = JSON.parse(JSON.stringify(i)); m.set(i.id, q.id = nid('f') + '_' + FL.n()); out.push(q); return q; }; src.filter(i => i.type === 'wall' && i.st !== 'demo' && wallSide(i, wallLen(i) || 1).x).forEach(cp); src.filter(i => i.type === 'open' && i.kind === 'window' && m.has(i.wall)).forEach(o => { const w = o.wall; cp(o).wall = m.get(w); }); src.filter(i => i.type === 'eq' && /^(rccol|rcolr|stcol|boxcol|pipcol|stairu|stairc|lift)$/.test(i.k)).forEach(cp);
      S.fl.h[S.fl.cur] = S.site.H; S.fl.h.push(h || S.site.H); S.fl.st.push({ items: out }); viewAll = false; FL.swap(FL.n() - 1); sel = null; multi.clear(); rebuild(); props(); },
    del(i) { if (!S.fl || FL.n() < 2) return; commit(); if (S.fl.cur === i) FL.swap(i ? i - 1 : 1); S.fl.st.splice(i, 1); S.fl.h.splice(i, 1); if (S.fl.name) S.fl.name.splice(i, 1); if (S.fl.cur > i) S.fl.cur--; if (S.fl.h.length < 2) { S.site.H = S.fl.h[0]; delete S.fl; viewAll = false; } sel = null; multi.clear(); rebuild(); props(); }
  };
  // พื้นชั้นบน ขอบพื้น และดาดฟ้า: คิดจากขอบเขตห้องและผนังนอก
  function shell(i, roof) { const g = new THREE.Group(), rs = S.items.filter(q => q.type === 'room' && !q.out && q.st !== 'demo'), sty = S.fl.sty || {}, cE = sty.band ?? 0xe9ebea, ex = S.items.filter(q => q.type === 'wall' && q.st !== 'demo').map(w => [w, wallSide(w, wallLen(w) || 1)]).filter(q => q[1].x);
    const slab = (r, z, t, m) => { const me = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(G.pts(r).map(p => new THREE.Vector2(p[0], p[1]))), { depth: t, bevelEnabled: false }), m); me.rotation.x = -Math.PI / 2; me.position.y = z; g.add(me); };
    const band = (z, h, ov, c, srf) => ex.forEach(([w]) => { const L = wallLen(w), a = Math.atan2(w.y2 - w.y1, w.x2 - w.x1), t = (w.t || .1) + ov * 2, me = new THREE.Mesh(new THREE.BoxGeometry(L + t, h, t), mat(c, 1, RL.on ? srf : undefined)); me.position.copy(P3((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, z + h / 2)); me.rotation.y = a; g.add(me); });
    if (i) { rs.filter(r => !r.open).forEach(r => slab(r, -.16, .165, mat(0xb8b2ac))); band(-.5, .52, .06, cE, sty.srf || 'plaster'); }
    if (roof) { rs.forEach(r => slab(r, S.site.H, .15, mat(0xb8b5ad, 1, RL.on ? 'slab' : undefined))); band(S.site.H - .35, 1.25, .06, cE, sty.srf || 'plaster'); band(S.site.H + .9, .06, .12, 0x6f787c, ''); }
    return g; }
  function otherFloors() { const f = S.fl; if (!f) return; const c = f.cur, b0 = FL.base(c), show = !cutWalls && !hidZ.size && !(window.BL && window.BL.st.on), used = new Set(), key = [RL.on, xray, viewAll, S.kind, JSON.stringify(f.sty || 0)].join();
    const roof = viewAll && f.roof !== 0, mine = shell(c, roof && c === f.h.length - 1); mine.traverse(n => { n.raycast = () => {}; n.userData.shell = 1; }); world.add(mine); if (show) for (let i = 0; i < f.h.length; i++) { if (i === c || i > c && !viewAll) continue; const src = f.st[i].items; let q = oth.get(src); if (!q || q.key !== key || q.H !== f.h[i]) { if (q) q.g.traverse(n => n.geometry && !n.geometry.userData.keep && n.geometry.dispose());
        const g = new THREE.Group(), n = labels.length, sL = showLabels; showLabels = false; const keepI = S.items, keepH = S.site.H; S.items = src; S.site.H = f.h[i]; try { for (const it of src) { if (['dim', 'note', 'ink'].includes(it.type)) continue; const o = buildItem(it); if (o) g.add(o); } g.add(shell(i, roof && i === f.h.length - 1)); } finally { S.items = keepI; S.site.H = keepH; showLabels = sL; labels.length = n; } g.traverse(n => { n.raycast = () => {}; n.userData.other = 1; }); q = { g, key, H: f.h[i] }; oth.set(src, q); }
      used.add(src); q.g.position.y = FL.base(i) - b0; q.g.userData.cache = 1; world.add(q.g); }
    for (const [k, q] of [...oth]) if (!used.has(k) && !f.st.some(s => s && s.items === k)) { q.g.traverse(n => n.geometry && !n.geometry.userData.keep && n.geometry.dispose()); oth.delete(k); } }

  // ---------- build scene from S ----------
  const labels = [];
  function rebuild() {
    if (sel) multi.clear(); else if (multi.size) { const h = new Set(S.items.map(i => i.id)); for (const k of [...multi]) if (!h.has(k)) multi.delete(k); }
    while (world.children.length) { const o = world.children.pop(); if (o.userData.cache) continue; o.traverse(n => { if (n.geometry && !n.geometry.userData.keep) n.geometry.dispose(); }); }
    labels.length = 0;
    if (!S.fl) viewAll = false; const { L, W } = S.site, gz = FL.base(FL.cur());
    // site floor + grid
    const fl = boxMesh(-1, -1, -.06 - gz, L + 1, W + 1, -.01 - gz, RL.on && S.kind === 'house' ? mat(0x5b7340, 1, 'grass') : mat(RL.on ? 0xc9cac5 : 0xcfd8d4, 1, 'slab')); fl.userData.ground = 1; world.add(fl);
    const grid = new THREE.GridHelper(Math.max(L, W) + 2, Math.round((Math.max(L, W) + 2) / 1), 0x9fb0a8, 0xbfcac5); if (RL.on) { grid.material.transparent = true; grid.material.opacity = .3; grid.material.color.set(0x7d8a84); grid.renderOrder = -4; grid.material.depthWrite = false; }
    grid.position.set((Math.max(L, W) + 2) / 2 - 1, 0, -(Math.max(L, W) + 2) / 2 + 1); world.add(grid);
    const vis = zoneVis(); zClip = hidZ.size ? vis : null; if (sel) { const q = S.items.find(i => i.id === sel); if (q && !vis(q)) { sel = null; setTimeout(props, 0); } }
    for (const it of S.items) {
      if (!vis(it)) continue; if (it.dim || it.id === sel || it.type === 'dim' || S.dims && (it.type === 'open' || LIB.isTray(it.sys))) dims3(it, it.id === sel); const g = buildItem(it); if (!g) continue;
      g.traverse(n => { n.userData.id = it.id; if (n.isMesh && isS(it.id) && it.type !== 'eq' && it.type !== 'room') n.material = selMat; });
      if (it.type === 'eq' && it.id === sel && !cutWalls) { const sp = LIB.items[it.k], z = it.z ?? sp.z; if (Math.abs(z) > .02) labels.push([`สูงจากพื้น ${r2(z).toFixed(2)} ม.`, P3(it.x, it.y, z / 2), 'sel']); }
      world.add(g);
    }
    zClip = null; otherFloors(); if (viewAll) labels.length = 0; RL.after(world, S.site, S.kind === 'house', gz); fx.after && fx.after();
    drawDraft();
    onChange();
  }
  // ---------- เปิด/ปิดโซน (มุมมองเท่านั้น ไม่เปลี่ยนแบบ ไม่กระทบ Report และการคำนวณ) ----------
  const hidZ = new Set(); // id ห้อง หรือ '-' = นอกห้อง
  function zoneVis() {
    if (!hidZ.size) { const f = () => true; f.frac = () => 1; f.range = w => [0, wallLen(w)]; return f; } const rs = S.items.filter(i => i.type === 'room'), at = (x, y) => { const r = rs.find(r => G.in(r, x, y)); return r ? r.id : '-'; }, hz = new Set(hidZ), on = id => !hz.has(id);
    const wall = w => { const L = wallLen(w) || 1, nx = -(w.y2 - w.y1) / L * .3, ny = (w.x2 - w.x1) / L * .3, n = Math.max(2, Math.ceil(L)), z = new Set(); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = w.x1 + (w.x2 - w.x1) * t, y = w.y1 + (w.y2 - w.y1) * t; z.add(at(x + nx, y + ny)); z.add(at(x - nx, y - ny)); } if (z.size > 1) z.delete('-'); return [...z].some(on); };
    const side = (w, x, y) => { const L = wallLen(w) || 1, nx = -(w.y2 - w.y1) / L * .3, ny = (w.x2 - w.x1) / L * .3, a = at(x + nx, y + ny), b = at(x - nx, y - ny); return a === '-' && b !== '-' ? on(b) : b === '-' && a !== '-' ? on(a) : on(a) || on(b); };
    const f = i => i.type === 'open' ? (() => { const w = S.items.find(q => q.id === i.wall); if (!w) return false; const t = i.pos / (wallLen(w) || 1); return side(w, w.x1 + (w.x2 - w.x1) * t, w.y1 + (w.y2 - w.y1) * t); })() : i.type === 'room' ? on(i.id) : i.type === 'wall' ? wall(i) : i.type === 'ink' ? on(at(i.pts[0][0], i.pts[0][1])) : i.type === 'eq' || i.type === 'note' ? on(at(i.x, i.y)) : i.type === 'dim' ? on(at((i.x1 + i.x2) / 2, (i.y1 + i.y2) / 2)) : i.type === 'mep' ? i.pts.some((p, j) => { if (on(at(p[0], p[1]))) return true; const q = i.pts[j + 1]; if (!q) return false; for (let k = 1; k < 8; k++) if (on(at(p[0] + (q[0] - p[0]) * k / 8, p[1] + (q[1] - p[1]) * k / 8))) return true; return false; }) : true;
    f.range = w => { const L = wallLen(w), n = Math.max(4, Math.ceil(L * 4)); let a = L, b = 0; for (let i = 0; i < n; i++) { const t = (i + .5) / n; if (side(w, w.x1 + (w.x2 - w.x1) * t, w.y1 + (w.y2 - w.y1) * t)) { a = Math.min(a, i / n * L); b = Math.max(b, (i + 1) / n * L); } } return [Math.max(0, a - .1), Math.min(L, b + .1)]; };
    f.frac = w => { const n = Math.max(4, Math.ceil(wallLen(w) * 4)); let c = 0; for (let i = 0; i < n; i++) { const t = (i + .5) / n; if (side(w, w.x1 + (w.x2 - w.x1) * t, w.y1 + (w.y2 - w.y1) * t)) c++; } return c / n; }; return f;
  }
  // ---------- อุปกรณ์: หันหลังเข้าผนัง, กรอบและเส้นบอกระดับของชิ้นที่เลือก ----------
  const ghost = new THREE.MeshLambertMaterial({ color: 0xdfe5e2, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false }), ghostL = new THREE.LineBasicMaterial({ color: 0x8b9893, transparent: true, opacity: .35 }); ghost.userData.keep = ghostL.userData.keep = 1;
  const GREY = new THREE.Color(0x9aa39f), edgeMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: .4 }), pinkMat = new THREE.LineBasicMaterial({ color: 0xff2d7a, depthTest: false, transparent: true }); edgeMat.userData.keep = pinkMat.userData.keep = 1; const noteMat = new THREE.LineBasicMaterial({ color: 0xb45309 }); noteMat.userData.keep = 1;
  // แขวน/ยึดผนัง: หันได้ทั้ง 4 ทิศและเลื่อนให้แนบผนังเมื่อวาง · แอร์ที่หมุนเองแล้วแต่หน้าชนผนังจะกลับด้านให้ด้วย
  const HANG = new Set('ac9 ac12 ac24 acwall exac tv heater mdb db outlet switch emlight exit exdb exsw exout fhc rgrille urinal'.split(' ')), AIR = new Set('ac9 ac12 ac24 acwall exac acstand acceil ac1way crac'.split(' '));
  function gap4(it, a) { const bx = Math.sin(a), by = Math.cos(a), hw = S.items.filter(q => q.type === 'wall'), E = hw.length ? hw : S.items.filter(q => q.type === 'room').flatMap(r => { const P = G.pts(r); return P.map((p, i) => { const n = P[(i + 1) % P.length]; return { x1: p[0], y1: p[1], x2: n[0], y2: n[1], t: 0 }; }); });
    return [[bx, by], [by, -bx], [-bx, -by], [-by, bx]].map(([ux, uy]) => { let m = 9, w = null; for (const q of E) { const ex = q.x2 - q.x1, ey = q.y2 - q.y1, den = ux * ey - uy * ex; if (Math.abs(den) < 1e-6) continue; const rx = q.x1 - it.x, ry = q.y1 - it.y, t = (rx * ey - ry * ex) / den, u = (rx * uy - ry * ux) / den; if (t > -.3 && u > -.02 && u < 1.02) { const v = t < 0 ? .15 - t : t; if (v < m) { m = v; w = q; } } } return { m, w, u: [ux, uy] }; }); } // หลัง, ข้าง 90°, หน้า, ข้าง 270°
  function backFlip(it, w, d) { const air = AIR.has(it.k); if (it.fr && !air || !air && !BMD.BACK.has(it.k)) return 0; const g = gap4(it, (it.rot || 0) * Math.PI / 180), [b, r, f, l] = g.map(q => q.m);
    if (f < b - .05 && f < d / 2 + (it.fr ? .35 : .6)) return 180; if (it.fr || b < d / 2 + .6 || !(HANG.has(it.k) || air || it.k === 'cdu')) return 0; const s = Math.min(l, r); return s < w / 2 + .45 ? r <= l ? 90 : 270 : 0; }
  // เลื่อนของที่แขวนผนังให้หลังแนบผิวผนัง (เฉพาะตอนวางหรือปล่อยเมาส์)
  function toWall(it) { if (!HANG.has(it.k) || it.fr) return; const s = LIB.items[it.k], w = it.w ?? s.w, d = it.d ?? s.d, b = gap4(it, ((it.rot || 0) + backFlip(it, w, d)) * Math.PI / 180)[0]; if (!b.w || b.m > Math.max(w / 2, d / 2) + .6) return; const L = Math.hypot(b.w.x2 - b.w.x1, b.w.y2 - b.w.y1) || 1, nx = -(b.w.y2 - b.w.y1) / L, ny = (b.w.x2 - b.w.x1) / L, k = (it.x - b.w.x1) * nx + (it.y - b.w.y1) * ny, want = (b.w.t || .1) / 2 + d / 2 + .005, sg = k * 1 >= 0 ? 1 : -1; it.x = r2(it.x + nx * (want * sg - k)); it.y = r2(it.y + ny * (want * sg - k)); }
  const seg3 = (P, m = pinkMat) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(P), m); l.renderOrder = 9; l.raycast = () => {}; return l; };
  function selMark(g, w, d, h, z, rot) { const bg = new THREE.BoxGeometry(w + .04, h + .04, d + .04), eg = new THREE.EdgesGeometry(bg); bg.dispose(); const b = new THREE.LineSegments(eg, pinkMat); b.position.y = h / 2; b.rotation.y = -rot * Math.PI / 180; b.renderOrder = 9; b.raycast = () => {}; g.add(b);
    if (!cutWalls && Math.abs(z) > .02) { g.add(seg3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -z, 0), new THREE.Vector3(-.12, -z, 0), new THREE.Vector3(.12, -z, 0), new THREE.Vector3(0, -z, -.12), new THREE.Vector3(0, -z, .12)])); } }
  function wallOpenings(w) { return S.items.filter(o => o.type === 'open' && o.wall === w.id).sort((a, b) => a.pos - b.pos); }
  function wallLen(w) { return Math.hypot(w.x2 - w.x1, w.y2 - w.y1); }
  // ---------- ผิวพื้น ----------
  const fMats = {};
  function floorMat(it, rs) { const k = it.floor; if (k === 'col') { const c = parseInt((it.fcol || '#b9b8b3').slice(1), 16); return { m: mat(c), c }; } const f = k && k !== 'room' && LIB.floors[k], t = f && BMD.floorTex(k); if (!t) return { m: RL.on ? RL.roomFloor(it.cls, rs.c) : mat(rs.c), c: rs.c }; const fk = RL.on ? 'R' + k : k; if (!fMats[fk]) { const x = new THREE.CanvasTexture(t.cv); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / t.w, 1 / t.h); x.anisotropy = 8; fMats[fk] = RL.on ? RL.floorMap(x, k) : lit(new THREE.MeshLambertMaterial({ map: x, color: 0xc8c8c8 })); } return { m: fMats[fk], c: f.c }; }
  // ---------- เส้นบอกระยะ 3 มิติ ----------
  const dimMat = new THREE.LineBasicMaterial({ color: 0x0f766e, depthTest: false, transparent: true }); dimMat.userData.keep = 1;
  // ระยะของช่องเปิด: จากขอบซ้าย/ช่องข้างเคียง ความกว้าง และถึงขอบขวา
  function openDims(o) { const w = S.items.find(q => q.id === o.wall); if (!w) return null; const L = wallLen(w) || 1, c = (w.x2 - w.x1) / L, s = (w.y2 - w.y1) / L, a = Math.max(0, o.pos - o.w / 2), b = Math.min(L, o.pos + o.w / 2), nb = wallOpenings(w).filter(q => q !== o), l = Math.max(0, ...nb.map(q => q.pos + q.w / 2).filter(v => v <= a + .001)), r = Math.min(L, ...nb.map(q => q.pos - q.w / 2).filter(v => v >= b - .001)), at = d => [w.x1 + c * d, w.y1 + s * d]; return { w, n: [-s, c], h: [[at(l), at(a)], [at(a), at(b)], [at(b), at(r)]] }; }
  function dims3(it, isSel) {
    if (cutWalls && it.type !== 'room' && it.type !== 'mep' && it.type !== 'dim') return; const seg = [], A = (a, b, txt, n = [0, 0, 1]) => { const d = b.clone().sub(a), l = d.length(); if (l < .03) return; d.normalize(); const u = new THREE.Vector3(n[0], n[2], -n[1]).multiplyScalar(.07); seg.push(a, b); for (const p of [a, b]) seg.push(p.clone().addScaledVector(d, -.05).add(u), p.clone().addScaledVector(d, .05).sub(u)); labels.push([txt || r2(l).toFixed(2), a.clone().add(b).multiplyScalar(.5), 'dm']); };
    if (it.type === 'open') { const D = openDims(it); if (!D) return; const t = (D.w.t || .1) / 2 + .12, sl = it.kind === 'window' ? it.sill ?? .9 : 0, z = sl + it.h + .15, off = (p, h) => P3(p[0] - D.n[0] * t, p[1] - D.n[1] * t, h); const e = D.h[1][1]; if (it.kind === 'window') { const c = [(D.h[1][0][0] + e[0]) / 2, (D.h[1][0][1] + e[1]) / 2]; labels.push([`${r2(it.w)} × ${r2(it.h)} = ${r2(it.w * it.h).toFixed(2)} ตร.ม.`, off(c, sl + it.h / 2), 'dm']); } D.h.forEach(m => A(off(m[0], z), off(m[1], z))); A(off(e, sl), off(e, sl + it.h), `สูง ${r2(it.h).toFixed(2)}`, [D.n[0], D.n[1], 0]); if (sl > .02) A(off(e, 0), off(e, sl), `ขอบล่าง ${r2(sl).toFixed(2)}`, [D.n[0], D.n[1], 0]); }
    if (it.type === 'wall' && (isSel || it.dim)) { const L = wallLen(it) || 1, n = [-(it.y2 - it.y1) / L, (it.x2 - it.x1) / L], t = (it.t || .1) / 2 + .15, p = (x, y, z) => P3(x - n[0] * t, y - n[1] * t, z), ar = L * it.h - wallOpenings(it).reduce((s, o) => s + o.w * Math.min(o.h, it.h), 0); A(p(it.x1, it.y1, it.h + .1), p(it.x2, it.y2, it.h + .1), `ยาว ${r2(L).toFixed(2)} ม. · สุทธิ ${r2(ar)} ตร.ม.`); A(p(it.x2, it.y2, 0), p(it.x2, it.y2, it.h), `สูง ${r2(it.h).toFixed(2)}`, [n[0], n[1], 0]); }
    if (it.type === 'room' && (isSel || it.dim)) { const P = G.pts(it), z = .08 + Math.max(0, it.lv || 0); if (P.length < 13) P.forEach((a, i) => { const b = P[(i + 1) % P.length]; A(P3(a[0], a[1], z), P3(b[0], b[1], z)); }); else { A(P3(it.x, it.y + it.d / 2, z), P3(it.x + it.w, it.y + it.d / 2, z), `${it.shape === 'circle' ? 'Ø ' : ''}${r2(it.w).toFixed(2)}`); if (it.shape !== 'circle') A(P3(it.x + it.w / 2, it.y, z), P3(it.x + it.w / 2, it.y + it.d, z)); } }
    if (it.type === 'mep') { const sy = LIB.systems[it.sys], sz = (it.size || sy.size) / 1000, zz = p => (cutWalls ? Math.min(p[2] ?? it.z, 1) : p[2] ?? it.z) + (sy.shape === 'round' ? sz / 2 : .1) + .06; for (let i = 1; i < it.pts.length; i++) { const a = it.pts[i - 1], b = it.pts[i]; A(P3(a[0], a[1], zz(a)), P3(b[0], b[1], zz(b))); } const e = it.pts[it.pts.length - 1]; labels.push([`รวม ${r2(mepLen(it)).toFixed(2)} ม.${LIB.isTray(it.sys) ? ` × กว้าง ${sz * 1000} มม. = ${r2(mepLen(it) * sz).toFixed(2)} ตร.ม.` : ''}`, P3(e[0], e[1], zz(e) + .3), 'dm']); }
    if (it.type === 'eq' && (isSel || it.dim)) { const h = .05 + (cutWalls ? 0 : Math.max(0, it.z ?? LIB.items[it.k].z ?? 0)), ry = (dx, dy) => { let m = 1e9; for (const w of S.items) { if (w.type !== 'wall' || w.h < h) continue; const ex = w.x2 - w.x1, ey = w.y2 - w.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) continue; const rx = w.x1 - it.x, ry = w.y1 - it.y, t = (rx * ey - ry * ex) / den, u = (rx * dy - ry * dx) / den; if (t > .02 && u > -.01 && u < 1.01) m = Math.min(m, t - (w.t || .1) / 2); } return m; }; for (const [p, q] of [[[-1, 0], [1, 0]], [[0, -1], [0, 1]]]) { const a = ry(...p), b = ry(...q), m = Math.min(a, b); if (m > 200 || m < .1) continue; const v = a <= b ? p : q; A(P3(it.x, it.y, h), P3(it.x + v[0] * m, it.y + v[1] * m, h)); } }
    if (it.type === 'dim') A(P3(it.x1, it.y1, it.z ?? .05), P3(it.x2, it.y2, it.z ?? .05), it.text ? `${it.text} ${r2(Math.hypot(it.x2 - it.x1, it.y2 - it.y1)).toFixed(2)}` : '');
    if (seg.length) { const l = seg3(seg, dimMat); l.traverse(n => { n.userData.dims = 1; }); world.add(l); }
  }
  // ผนังนอก: ทิศที่หันออกนอกอาคาร
  function wallSide(w, len) { const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2; let nx = -(w.y2 - w.y1) / len, ny = (w.x2 - w.x1) / len; const rs = S.items.filter(i => i.type === 'room' && !i.out), at = s => rs.some(r => G.in(r, mx + nx * s, my + ny * s)), a = at(.4), b = at(-.4); let x = 0; if (rs.length) { x = a !== b; if (a) { nx = -nx; ny = -ny; } } else { x = 1; const W = S.items.filter(i => i.type === 'wall'), cx = W.reduce((t, i) => t + i.x1 + i.x2, 0) / W.length / 2, cy = W.reduce((t, i) => t + i.y1 + i.y2, 0) / W.length / 2, k = (mx - cx) * nx + (my - cy) * ny; if (Math.abs(k) < .5) x = 0; if (k < 0) { nx = -nx; ny = -ny; } } return { x, p: P3(mx, my), n: P3(nx, ny) }; }
  let zClip = null; // ตัดผนังยาวให้เหลือช่วงในโซนที่เปิด (เฉพาะการแสดงผล ไม่กระทบไฟล์ส่งออก)
  function buildItem(it) {
    const g = new THREE.Group();
    if (it.type === 'wall') {
      const spec = LIB.walls[it.mat] || LIB.walls.brick, len = wallLen(it); if (len < .01) return null;
      const H = cutWalls ? Math.min(1.2, it.h) : it.h, t = it.t || spec.t, srf = RL.on ? RL.wallSrf(it.mat) : '', m = RL.on ? stMat(it, spec.c, spec.a || 1, srf) : stMat(it, spec.c, xray && !viewAll ? .24 : spec.a || (cutWalls ? 1 : .92)), gm = RL.on && xray && !viewAll && !cutWalls && it.st !== 'demo' ? mat(spec.c, .1) : null; if (RL.on && gm) g.userData.wall = wallSide(it, len);
      const ang = Math.atan2(it.y2 - it.y1, it.x2 - it.x1);
      let lo = 0, hi = len; if (zClip) { const r = zClip.range(it); lo = r[0]; hi = r[1]; }
      const seg = (a, b, z0, z1) => { a = Math.max(a, lo); b = Math.min(b, hi); if (b - a < .005 || z1 - z0 < .005) return; const me = new THREE.Mesh(new THREE.BoxGeometry(b - a, z1 - z0, t), m);
        const mid = (a + b) / 2; me.position.copy(P3(it.x1 + Math.cos(ang) * mid, it.y1 + Math.sin(ang) * mid, (z0 + z1) / 2)); me.rotation.y = ang; me.userData.ws = 1; g.add(me);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(me.geometry), new THREE.LineBasicMaterial({ color: 0x55615c })); e.position.copy(me.position); e.rotation.copy(me.rotation); if (RL.on) { e.visible = false; if (gm) { e.userData.we = 1; me.userData.wm = m; me.userData.wg = gm; } } g.add(e); };
      let cur = 0;
      for (const o of wallOpenings(it)) {
        if (o.pos < lo || o.pos > hi) continue;
        const a = Math.max(0, o.pos - o.w / 2), b = Math.min(len, o.pos + o.w / 2), sill = o.kind === 'window' ? (o.sill ?? .9) : 0, top = sill + o.h;
        seg(cur, a, 0, H); if (sill > 0) seg(a, b, 0, Math.min(sill, H)); if (top < H) seg(a, b, top, H);
        // leaf / glass
        if (!cutWalls || sill < 1.2) { const mid = (a + b) / 2, oh = Math.min(top, it.h) - sill, B = BMD.build(`#|${o.kind}|${o.swing || (o.kind === 'window' ? 'บานเลื่อน' : 'สวิง')}|${o.fire ? 1 : 0}`, r2(b - a), t, r2(oh)), lf = new THREE.Group(), os = o.st || it.st;
          B.sets.forEach(q => { const me = new THREE.Mesh(q.geo, os === 'demo' ? mat(0xdc2626, .35) : mat(os === 'exist' ? new THREE.Color(q.c).lerp(GREY, .22).getHex() : q.c, q.a)); lf.add(me); }); if (B.edge && os !== 'demo' && !RL.on) lf.add(new THREE.LineSegments(B.edge, edgeMat));
          if (isS(o.id)) { const bg = new THREE.BoxGeometry(b - a + .04, oh + .04, t + .12), bx = new THREE.LineSegments(new THREE.EdgesGeometry(bg), pinkMat); bg.dispose(); bx.position.y = oh / 2; bx.renderOrder = 9; bx.raycast = () => {}; lf.add(bx); }
          lf.userData.faces = B.faces; lf.userData.st = os; lf.position.copy(P3(it.x1 + Math.cos(ang) * mid, it.y1 + Math.sin(ang) * mid, sill)); lf.rotation.y = ang; lf.traverse(n => { n.userData.oid = o.id; }); g.add(lf);
          if (showLabels && o.label) labels.push([o.label, P3(it.x1 + Math.cos(ang) * mid, it.y1 + Math.sin(ang) * mid, Math.min(top, H) + .2), 'eq']); }
        cur = b;
      }
      seg(cur, len, 0, H); // มุมเอียง: อุดรอยต่อผนังให้เต็ม
      if (it.jt && lo < .01 && (!xray || RL.on)) { const j = new THREE.Mesh(new THREE.CylinderGeometry(t / 2, t / 2, H, 14), m); j.position.copy(P3(it.x1, it.y1, H / 2)); if (gm) { j.userData.wm = m; j.userData.wg = gm; } g.add(j); }
      return g;
    }
    if (it.type === 'ink') { g.add(inkMesh(it.pts, isS(it.id) ? it.w * 1.6 : it.w, isS(it.id) ? inkMat('#ff2d7a') : inkMat(it.c || '#dc2626'))); return g; }
    if (it.type === 'note') { const z = it.z ?? 1.5; g.add(seg3([P3(it.x, it.y, 0), P3(it.x, it.y, z)], noteMat)); const c = new THREE.Mesh(new THREE.ConeGeometry(.1, .25, 12), mat(0xb45309)); c.rotation.x = Math.PI; c.position.copy(P3(it.x, it.y, .125)); g.add(c); if (showLabels) labels.push([it.text || 'โน้ต', P3(it.x, it.y, z), it.id === sel ? 'sel' : 'nt']); return g; }
    if (it.type === 'room') {
      const rs = LIB.rooms[it.cls] || LIB.rooms.gen;
      const P = G.pts(it), lv = Math.max(0, it.lv || 0), sh = new THREE.Shape(P.map(p => new THREE.Vector2(p[0], p[1]))), fm = floorMat(it, rs), me = new THREE.Mesh(new THREE.ShapeGeometry(sh), it.st === 'demo' ? mat(0xdc2626, .35) : fm.m); me.rotation.x = -Math.PI / 2; me.position.y = .02 + lv; me.userData.xc = fm.c; g.add(me);
      if (it.open && FL.cur()) me.visible = false;
      if (lv > .01) { const ex = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: lv, bevelEnabled: false }), mat(0xb3aea8)); ex.rotation.x = -Math.PI / 2; ex.position.y = .01; g.add(ex); }
      if (isS(it.id)) { const o = P.map(p => P3(p[0], p[1], .06 + lv)); g.add(seg3(o.flatMap((p, i) => [p, o[(i + 1) % o.length]]))); }
      const c = G.mid(it); labels.push([`${it.name || rs.name} · ${r2(G.area(it))} ตร.ม.${it.lv ? ` · ${it.lv > 0 ? '+' : ''}${r2(it.lv).toFixed(2)}` : ''}`, P3(c[0], c[1], .1 + lv), 'rm']);
      return g;
    }
    if (it.type === 'eq') {
      const sp = LIB.items[it.k]; if (!sp) return null;
      const w = it.w ?? sp.w, d = it.d ?? sp.d, h = it.h ?? sp.h, z = it.z ?? sp.z; if (cutWalls && S.fl && z > S.site.H) return null; const B = BMD.build(it.k === 'ahu' && window.BHV ? (/OAU|FAU|PAU/i.test(it.label || '') ? 'h_oau' : 'h_ahu') + (fx.pres && fx.pres.open ? 'o' : '') : it.k, w, d, h), inner = new THREE.Group();
      const lampOn = fx.glow && !it.off, col = c => it.st === 'exist' ? new THREE.Color(c).lerp(GREY, .22).getHex() : c;
      B.sets.forEach(q => inner.add(new THREE.Mesh(q.geo, it.st === 'demo' ? mat(0xdc2626, .35) : q.g && lampOn ? glowMat : mat(col(q.g && it.off ? 0x9aa3a8 : q.c), q.a))));
      if (B.edge && it.st !== 'demo' && !RL.on) inner.add(new THREE.LineSegments(B.edge, edgeMat));
      inner.userData.faces = B.faces; const flip = backFlip(it, w, d); if (isS(it.id)) selMark(g, w, d, h, z, (it.rot || 0) + flip);
      inner.rotation.y = -((it.rot || 0) + flip) * Math.PI / 180;
      g.add(inner); g.position.copy(P3(it.x, it.y, cutWalls && z > 1.5 ? .05 : z));
      if (showLabels && (it.id === sel || sp.panel || it.label || !sp.ceil && !sp.hi && sp.cat !== 'str' && w * d > .04 && !['rack', 'rccol', 'stcol', 'outlet', 'switch', 'exsw', 'exout', 'fd', 'mh', 'emlight', 'exit', 'cdu'].includes(it.k))) labels.push([it.label || sp.name, P3(it.x, it.y, (cutWalls && z > 1.5 ? .05 : z) + h + .15), it.id === sel ? 'sel' : sp.panel ? 'pn' : 'eq']);
      return g;
    }
    if (it.type === 'mep') {
      const sy = LIB.systems[it.sys] || LIB.systems.cw, s = (it.size || sy.size) / 1000, m = stMat(it, sy.c);
      const pts = it.pts; if (!pts || pts.length < 2) return null;
      const zz = p => { const z = p[2] ?? it.z; return cutWalls ? Math.min(z, 1.0) : z; };
      if (window.BHV && !lite && BHV.is(it)) { const K = { duct: S.dth === 'foil' ? 'foil' : 'galv', foil: 'foil', flex: 'flexd', metal: 'met', paint: 'pnt' }; BHV.duct(it, pts.map(p => [p[0], p[1], zz(p)]), S, { plain: cutWalls, hang: !cutWalls && !it.nohg, ceil: fx.pres && fx.pres.beam && !viewAll ? BPRES.top(S) : S.site.H }).forEach(q => { const me = new THREE.Mesh(q.geo, stMat(it, q.hex, 1, RL.on ? K[q.k] : undefined)); me.castShadow = me.receiveShadow = true; g.add(me); }); }
      else window.BWAY.build(it, pts.map(p => [p[0], p[1], zz(p)]), { mat: c => stMat(it, c), hang: !cutWalls && !it.nohg, ceil: S.site.H }).forEach(q => g.add(q));
      for (const [dx, dy, za, zb] of it.drops || []) { const h = Math.abs(za - zb); if (h < .03 || cutWalls) continue; const me = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(s / 2, .01), Math.max(s / 2, .01), h, 8), m); me.position.copy(P3(dx, dy, (za + zb) / 2)); g.add(me); }
      if (it.drop) { const [xe, ye] = pts[pts.length - 1], h = it.z - (it.dropTo ?? 0.3); if (h > .05) { const me = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(s / 2, .012), Math.max(s / 2, .012), h, 10), m); me.position.copy(P3(xe, ye, (it.dropTo ?? .3) + h / 2)); g.add(me); } }
      return g;
    }
    return null;
  }

  // ---------- ห้องหลายรูปทรง ----------
  let rShape = 'rect', rFloor = 'room', hover = null; const rNum = id => { const v = parseFloat(($(id) || {}).value); return v > .3 ? v : 0; };
  // จุดมุมของห้องที่กำลังวาด
  function roomDraft() { const s = G.shapes[rShape], W = rNum('rW'), D = rNum('rD'); if (rShape === 'free') return draft.length ? [...draft, hover] : null; if (W || D) { const w = W || D / (s.ar || 1), d = s.ar ? w * s.ar : D || W; return s.f(w, d).map(p => [hover[0] + p[0], hover[1] + p[1]]); } if (!draft.length) return null; const a = draft[0]; let w = Math.abs(hover[0] - a[0]), d = Math.abs(hover[1] - a[1]); if (w < .3 && d < .3) return null; if (s.ar) { w = Math.max(w, d / s.ar); d = w * s.ar; } if (w < .3 || d < .3) return null; const x = hover[0] < a[0] ? a[0] - w : a[0], y = hover[1] < a[1] ? a[1] - d : a[1]; return s.f(w, d).map(p => [x + p[0], y + p[1]]); }
  const same = (a, b, t = .03) => Math.hypot(a[0] - b[0], a[1] - b[1]) < t, ends = w => [[w.x1, w.y1], [w.x2, w.y2]];
  function edgeWalls(r, mk) { const P = G.pts(r), sl = P.some((p, i) => { const q = P[(i + 1) % P.length]; return Math.abs(p[0] - q[0]) > .01 && Math.abs(p[1] - q[1]) > .01; }); P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (S.items.some(w => w.type === 'wall' && (([u, v]) => same(u, a) && same(v, b) || same(u, b) && same(v, a))(ends(w)))) return; const w = { id: nid('w'), type: 'wall', ...mk, x1: r2(a[0]), y1: r2(a[1]), x2: r2(b[0]), y2: r2(b[1]), room: r.id }; if (sl) w.jt = 1; S.items.push(w); }); }
  function addRoom(P, shape, walls) { const rs = LIB.rooms[roomKey], it = G.set({ id: nid('r'), type: 'room', cls: roomKey, name: rs.name, h: S.site.H }, P, shape); if (rFloor !== 'room') it.floor = rFloor; S.items.push(it); if (walls) edgeWalls(it, { mat: wallKey, t: LIB.walls[wallKey].t, h: +($('wallH') || {}).value || S.site.H }); return it; }
  // ผนังที่เป็นของห้องนี้: อยู่บนขอบห้องทั้งแนว และอีกฝั่งไม่ใช่ห้องอื่น
  function ownWalls(r, P) { return S.items.filter(w => { if (w.type !== 'wall') return false; const e = ends(w); if (!P.some((a, i) => { const s = [a, P[(i + 1) % P.length]]; return e.every(p => G.dist(s, ...p) < .06); })) return false; const L = wallLen(w) || 1, m = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], n = [-(w.y2 - w.y1) / L * .3, (w.x2 - w.x1) / L * .3]; return !S.items.some(q => q.type === 'room' && q !== r && [1, -1].some(k => G.in(q, m[0] + n[0] * k, m[1] + n[1] * k))); }); }
  // เปลี่ยนรูปห้องแล้วให้ผนัง ประตู หน้าต่างตามไปด้วย
  function refit(r, P0) { const W = ownWalls(r, P0); if (!W.length) return; const P = G.pts(r), n = P0.length, one = P.length === n && W.length === n && W.every(w => P0.some((a, i) => { const b = P0[(i + 1) % n], [u, v] = ends(w); return same(u, a, .06) && same(v, b, .06) || same(u, b, .06) && same(v, a, .06); }));
    if (one) { W.forEach(w => { const i = P0.findIndex((a, i) => { const b = P0[(i + 1) % n], [u, v] = ends(w); return same(u, a, .06) && same(v, b, .06) || same(u, b, .06) && same(v, a, .06); }), f = same([w.x1, w.y1], P0[i], .06), a = P[f ? i : (i + 1) % n], b = P[f ? (i + 1) % n : i], L0 = wallLen(w); w.x1 = r2(a[0]); w.y1 = r2(a[1]); w.x2 = r2(b[0]); w.y2 = r2(b[1]); const L = wallLen(w), k = L / (L0 || 1); wallOpenings(w).forEach(o => { o.pos = r2(Math.max(Math.min(o.w, L) / 2, Math.min(L - Math.min(o.w, L) / 2, o.pos * k))); }); }); return; }
    const O = W.flatMap(w => { const L = wallLen(w) || 1; return wallOpenings(w).map(o => [o, w.x1 + (w.x2 - w.x1) * o.pos / L, w.y1 + (w.y2 - w.y1) * o.pos / L]); }), k = W[0], ids = new Set(W.map(w => w.id)); S.items = S.items.filter(i => !ids.has(i.id)); edgeWalls(r, { mat: k.mat, t: k.t, h: k.h, ...(k.st ? { st: k.st } : {}) });
    O.forEach(([o, x, y]) => { let b = null; for (const w of S.items) { if (w.type !== 'wall') continue; const L = wallLen(w); if (L < .3) continue; const dx = (w.x2 - w.x1) / L, dy = (w.y2 - w.y1) / L, t = Math.max(0, Math.min(L, (x - w.x1) * dx + (y - w.y1) * dy)), d = Math.hypot(w.x1 + dx * t - x, w.y1 + dy * t - y) + (w.room === r.id ? 0 : 50) + (L < o.w ? 2 : 0); if (!b || d < b.d) b = { d, w, L, t }; } if (b) { o.wall = b.w.id; const h = Math.min(o.w, b.L) / 2; o.pos = r2(Math.max(h, Math.min(b.L - h, b.t))); } }); }
  function reshape(r, P, shape) { const P0 = G.pts(r); G.set(r, P, shape); refit(r, P0); }
  // จุดจับมุมห้อง
  const camDist = p => cam === ortho ? (ortho.top - ortho.bottom) / ortho.zoom * 1.1 : cam.position.distanceTo(p);
  // จุดหักของท่อ/ราง: ลากย้าย เพิ่ม ลบได้ · จุดที่ซ้อนกันแนวดิ่งและปลายท่อที่ต่อกันอยู่จะตามไปด้วย
  const sameP = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .06;
  function pipeH(it) { const P = it.pts, z = p => p[2] ?? it.z ?? 0, o = []; P.forEach((a, i) => { if (!(i && sameP(a, P[i - 1]))) o.push({ i, pipe: 1, z: z(a), p: P3(a[0], a[1], z(a)) }); const b = P[i + 1]; if (b && !sameP(a, b)) o.push({ i, mid: 1, pipe: 1, z: (z(a) + z(b)) / 2, p: P3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (z(a) + z(b)) / 2) }); }); return o; }
  function joints(it, i) { const a = it.pts[i], z = a[2] ?? it.z ?? 0, L = []; for (const m of S.items) { if (m.type !== 'mep' || m.st === 'demo') continue; m.pts.forEach((p, j) => { if (sameP(p, a) && (m === it || Math.abs((p[2] ?? m.z ?? 0) - z) < .5)) L.push([m, j]); }); } return L; }
  function handles() { const r = S.items.find(i => i.id === sel); if (r && r.type === 'mep' && r.pts.length < 60) return pipeH(r); if (!r || r.type !== 'room' || ['circle', 'oval', 'half', 'round'].includes(r.shape)) return []; const P = G.pts(r), z = .1 + Math.max(0, r.lv || 0); return P.flatMap((a, i) => { const b = P[(i + 1) % P.length]; return [{ i, p: P3(a[0], a[1], z) }, { i, mid: 1, p: P3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z) }]; }); }
  function hitHandle(e) { const q = cv.getBoundingClientRect(), R0 = e.pointerType === 'touch' ? 22 : 12; let b = null; handles().forEach(h => { const v = h.p.clone().project(cam), d = Math.hypot((v.x + 1) / 2 * q.width + q.left - e.clientX, (1 - v.y) / 2 * q.height + q.top - e.clientY); if (d < R0 && (!b || d < b.d - (h.mid ? 0 : 4))) b = { ...h, d }; }); return b; }

  // ---------- draft preview ----------
  function drawDraft() {
    RL.dirty();
    while (helpers.children.length) helpers.remove(helpers.children[0]);
    const pts = [...draft]; if (hover && draft.length && (tool === 'wall' || tool === 'mep' || tool === 'room' || tool === 'cal' || tool === 'meas' && draft.length < 2)) pts.push(hover);
    const rp = tool === 'room' && hover && roomDraft();
    if (rp && rp.length > 2 && !G.cross(rp)) { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rp.map(p => new THREE.Vector2(p[0], p[1])))), mat(0xff2d7a, .35)); m.material.side = THREE.DoubleSide; m.rotation.x = -Math.PI / 2; m.position.y = .06; helpers.add(m); const o = rp.map(p => P3(p[0], p[1], .07)); helpers.add(seg3(o.flatMap((p, i) => [p, o[(i + 1) % o.length]]))); } else if (pts.length > 1) {
      const z = tool === 'mep' ? toolLvl() : .05;
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => P3(p[0], p[1], z))), new THREE.LineBasicMaterial({ color: 0xff2d7a }));
      helpers.add(ln);
    }
    if (hover && tool !== 'sel') { const m = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2d7a })); m.position.copy(P3(hover[0], hover[1], tool === 'mep' ? toolLvl() : .05)); if (tool !== 'eq' && tool !== 'box') helpers.add(m); }
    if (hover && tool === 'eq') { const sp = LIB.items[eqKey]; if (sp) { const z = toolLvl(), me = new THREE.Group(), gm = mat(0xff2d7a, .45); BMD.build(eqKey, sp.w, sp.d, sp.h).sets.forEach(q => me.add(new THREE.Mesh(q.geo, gm))); me.position.copy(P3(hover[0], hover[1], z)); me.rotation.y = -(prevRot + backFlip({ k: eqKey, x: hover[0], y: hover[1], rot: prevRot }, sp.w, sp.d)) * Math.PI / 180; helpers.add(me); if (Math.abs(z) > .02) helpers.add(seg3([P3(hover[0], hover[1], 0), P3(hover[0], hover[1], z)])); } }
    const rh = tool === 'sel' && rotH(); if (rh) { const k = camDist(rh.p) * .011, m = new THREE.Mesh(new THREE.TorusGeometry(k, k * .3, 8, 20), new THREE.MeshBasicMaterial({ color: 0xff2d7a, depthTest: false, transparent: true })); m.position.copy(rh.p); m.rotation.x = -Math.PI / 2; m.renderOrder = 10; helpers.add(m, seg3([rh.a, rh.p])); }
    if (tool === 'sel') handles().forEach(h => { const k = h.mid ? .5 : 1, d = camDist(h.p) * .009 * k, m = new THREE.Mesh(new THREE.SphereGeometry(d, 12, 10), new THREE.MeshBasicMaterial({ color: h.mid ? 0xffffff : 0xff2d7a, depthTest: false, transparent: true, opacity: .95 })); m.position.copy(h.p); m.renderOrder = 10; helpers.add(m); });
    const dl = $('draftInfo'); if (dl) dl.textContent = draftText();
  }
  const swKey = { door: 'สวิง', window: 'บานเลื่อน' }; let libG = 'light', recent = []; try { recent = JSON.parse(localStorage.getItem('build-recent') || '[]').filter(k => LIB.items[k]); } catch (e) {}
  let prevRot = 0, eqZ = null; // eqZ = ระดับที่ผู้ใช้ตั้งก่อนวาง (null = ค่าของอุปกรณ์)
  const newZ = () => eqZ ?? (LIB.items[eqKey] || {}).z ?? 0;
  const curSysZ = () => { const v = parseFloat(($('mepZ') || {}).value); return isFinite(v) ? v : (LIB.systems[sysKey] || {}).z || 3; };
  function draftText() {
    if (tool === 'meas' && draft.length === 2) { const [a, b] = draft; return `ระยะ ${r2(Math.hypot(b[0] - a[0], b[1] - a[1])).toFixed(2)} ม. · แนวนอน ${r2(Math.abs(b[0] - a[0])).toFixed(2)} · แนวตั้ง ${r2(Math.abs(b[1] - a[1])).toFixed(2)} · คลิกเพื่อวัดใหม่`; }
    if (!hover) return '';
    const last = draft[draft.length - 1];
    const xy = `x ${r2(hover[0])} · y ${r2(hover[1])}`;
    if (last && (tool === 'wall' || tool === 'mep' || tool === 'cal' || tool === 'meas')) return `${xy} · ยาว ${r2(Math.hypot(hover[0] - last[0], hover[1] - last[1]))} ม.`;
    if (tool === 'room') { const P = roomDraft(); if (P && P.length > 1) { const X = P.map(p => p[0]), Y = P.map(p => p[1]), w = Math.max(...X) - Math.min(...X), d = Math.max(...Y) - Math.min(...Y), a = rShape === 'circle' || rShape === 'oval' ? Math.PI / 4 * w * d : Math.abs(G.sarea(P)); return `${rShape === 'free' && last ? `ยาว ${r2(Math.hypot(hover[0] - last[0], hover[1] - last[1]))} ม. · ` : ''}${r2(w)} × ${r2(d)} ม. · ${r2(a)} ตร.ม.`; } }
    return xy;
  }

  // ---------- ซูมตามตำแหน่งเมาส์/นิ้ว: จุดที่ชี้อยู่ที่เดิมบนจอ ----------
  const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // จุดในโมเดลที่ชี้อยู่ มองทะลุกระจก/ผนังโปร่ง · ชี้ที่ว่างให้ใช้ระยะของโมเดล ไม่พุ่งไปพื้นไกล ๆ
  function aim() { const v = new THREE.Vector3(), L = ray.intersectObjects(world.children, true).filter(q => { const m = q.object.material; return !q.object.isLine && !q.object.userData.ground && seen(q.object) && !(m && !Array.isArray(m) && m.transparent && m.opacity < .5); }), far = cam.position.distanceTo(ctl.target); if (L[0]) return L[0].point.clone(); const g = ray.ray.intersectPlane(ground, v), d = g ? Math.min(v.distanceTo(cam.position), far * 1.15) : far; return ray.ray.at(Math.max(.6, d), new THREE.Vector3()); }
  function zoomTo(P, k) { if (k > 1 && cam.position.distanceTo(ctl.target) > 1500) return; cam.position.sub(P).multiplyScalar(k).add(P); ctl.target.sub(P).multiplyScalar(k).add(P); if (cam.position.distanceTo(ctl.target) < .5) ctl.target.copy(cam.position).addScaledVector(cam.getWorldDirection(new THREE.Vector3()), .5); }
  cv.addEventListener('wheel', e => { e.preventDefault(); e.stopImmediatePropagation(); const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), k = Math.pow(1.0016, Math.max(-240, Math.min(240, px))); setMouse(e);
    if (cam === ortho) { const a = new THREE.Vector3(mouse.x, mouse.y, 0).unproject(cam); cam.zoom = Math.max(.05, Math.min(400, cam.zoom / k)); cam.updateProjectionMatrix(); const b = new THREE.Vector3(mouse.x, mouse.y, 0).unproject(cam).sub(a).negate(); cam.position.add(b); ctl.target.add(b); ctl.update(); return; }
    const P = aim(); if (k < 1 && P.distanceTo(cam.position) < .6) { const mv = ray.ray.direction.clone().multiplyScalar(.25); cam.position.add(mv); ctl.target.add(mv); } // ชิดผิวแล้ว: เดินผ่านเข้าไปต่อได้
    else zoomTo(P, k); ctl.update(); }, { passive: false, capture: true });
  // สองนิ้ว: ถ่างหุบเพื่อซูมตรงกลางนิ้ว ลากพร้อมกันเพื่อเลื่อน
  let pin = null; const two = e => { const [a, b] = e.touches; return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, d: Math.max(8, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) }; };
  cv.addEventListener('touchmove', e => { if (e.touches.length !== 2 || !ctl.enabled || dragging) { pin = null; return; } e.preventDefault(); e.stopImmediatePropagation(); const t = two(e); if (!pin) { setMouse(t); pin = { d: t.d, P: cam === ortho ? new THREE.Vector3(mouse.x, mouse.y, 0).unproject(cam) : aim() }; return; }
    const k = pin.d / t.d, P = pin.P; pin.d = t.d; if (cam === ortho) { cam.zoom = Math.max(.05, Math.min(400, cam.zoom / k)); cam.updateProjectionMatrix(); setMouse(t); const m = new THREE.Vector3(mouse.x, mouse.y, 0).unproject(cam).sub(P).negate(); m.y = 0; cam.position.add(m); ctl.target.add(m); }
    else { if (k > 1 || P.distanceTo(cam.position) > .6) zoomTo(P, k); setMouse(t); const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), P), q = ray.ray.intersectPlane(pl, new THREE.Vector3()); if (q) { q.sub(P).negate(); cam.position.add(q); ctl.target.add(q); } } ctl.update(); }, { passive: false, capture: true });
  for (const n of ['touchstart', 'touchend', 'touchcancel']) cv.addEventListener(n, () => { pin = null; }, { passive: true, capture: true });
  function focusSel() { const o = []; if (sel) world.children.forEach(g => { let y = null; g.traverse(n => { if (!y && (n.userData.id === sel || n.userData.oid === sel)) y = n; }); if (y) o.push(y.userData.oid === sel ? y : g); }); if (!o.length) return; const b = new THREE.Box3(); o.forEach(g => b.expandByObject(g)); const c = b.getCenter(new THREE.Vector3()), r = Math.max(.3, b.getSize(new THREE.Vector3()).length() / 2), d = cam.position.clone().sub(ctl.target).normalize(); ctl.target.copy(c); if (cam === ortho) { cam.position.set(c.x, cam.position.y, c.z + .001); cam.zoom = Math.min(400, (ortho.top - ortho.bottom) / (r * 4)); cam.updateProjectionMatrix(); } else cam.position.copy(c).addScaledVector(d, r * 3.2); ctl.update(); }

  // ---------- picking ----------
  function setMouse(e) { cam.updateMatrixWorld(); const r = cv.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, cam); }
  function groundPt(e, snap = true, lvl = 0) {
    setMouse(e); const v = new THREE.Vector3(); ground.constant = -lvl; const hitG = ray.ray.intersectPlane(ground, v); ground.constant = 0; if (!hitG) return null;
    let x = v.x, y = -v.z; const g = S.site.grid || .5;
    if (snap) { x = Math.round(x / g) * g; y = Math.round(y / g) * g; }
    const last = draft[draft.length - 1];
    if (last && (tool === 'wall' || tool === 'mep' || tool === 'room' && rShape === 'free') && !e.altKey) { const dx = x - last[0], dy = y - last[1]; if (Math.abs(dx) > Math.abs(dy) * 4) y = last[1]; else if (Math.abs(dy) > Math.abs(dx) * 4) x = last[0]; }
    return [r2(x), r2(y)];
  }
  // ระดับของเครื่องมือที่กำลังวาง เพื่อให้ของอยู่ใต้เมาส์พอดีแม้มองเฉียง
  const toolLvl = () => tool === 'eq' ? (z => cutWalls && z > 1.5 ? 0 : z)(newZ()) : tool === 'mep' ? (cutWalls ? Math.min(1, curSysZ()) : curSysZ()) : 0;
  // อุปกรณ์เกาะทีละ 5 ซม. (Shift = อิสระ) · ผนัง ห้อง ท่อ เกาะกริด
  function toolPt(e) { const l = toolLvl(); if (tool !== 'eq') return groundPt(e, !e.shiftKey, l); const p = groundPt(e, false, l), k = e.shiftKey ? .01 : .05; return p && p.map(v => r2(Math.round(v / k) * k)); }
  function pick(e) { if (viewAll || fx.pres) return null;
    pick.pt = null; setMouse(e); ray.params.Line.threshold = camDist(ctl.target) * .005; const all = ray.intersectObjects(world.children, true).filter(h => h.object.userData.id && !h.object.userData.ground), ln = all.filter(h => h.object.isLine); let hits = all.filter(h => !h.object.isLine);
    // จับจากผิวชิ้นงานจริงก่อน เส้นขอบใช้ช่วยเฉพาะของเล็กในระยะไม่กี่พิกเซล
    if (ln.length && !hits.some(h => { const i = S.items.find(q => q.id === h.object.userData.id); return h.object.userData.oid || i && i.type !== 'room' && i.type !== 'wall'; })) hits = [...ln.filter(h => { const i = S.items.find(q => q.id === h.object.userData.id); return i && i.type === 'eq'; }), ...hits];
    if (xray && hits.length) { const ty = h => (S.items.find(i => i.id === h.object.userData.id) || {}).type, k = hits.findIndex(h => h.object.userData.oid || !['wall', 'room'].includes(ty(h))); if (k > 0) hits.unshift(hits.splice(k, 1)[0]); }
    if (hits.length) pick.pt = hits[0].point; pick.sel = hits.find(h => isS(h.object.userData.id));
    return hits.length ? (hits[0].object.userData.oid ? hits[0].object.userData.oid : hits[0].object.userData.id) : null;
  }
  function nearestWall(p) {
    let best = null;
    for (const w of S.items) { if (w.type !== 'wall') continue;
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy; if (!L2) continue;
      let t = ((p[0] - w.x1) * dx + (p[1] - w.y1) * dy) / L2; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(w.x1 + t * dx - p[0], w.y1 + t * dy - p[1]); if (!best || d < best.d) best = { w, d, pos: t * Math.sqrt(L2) }; }
    return best && best.d < 1.0 ? best : null;
  }

  // ---------- history ----------
  // เก็บ items ขนาดพื้นที่ และผลออกแบบไฟฟ้า/น้ำไปด้วยกัน ย้อนแล้วรายการวัสดุต้องตรงกับแบบ
  const snapS = () => JSON.stringify({ i: S.items, s: S.site, e: S.elec, w: S.water, f: S.fl }), backS = t => { const q = JSON.parse(t); S.items = q.i; S.site = q.s; for (const [k, v] of [['elec', q.e], ['water', q.w], ['fl', q.f]]) if (v === undefined) delete S[k]; else S[k] = v; sel = null; multi.clear(); rebuild(); props(); };
  function commit() { undo.push(snapS()); if (undo.length > 60) undo.shift(); redo = []; }
  function doUndo() { if (!undo.length) return; redo.push(snapS()); backS(undo.pop()); }
  function doRedo() { if (!redo.length) return; undo.push(snapS()); backS(redo.pop()); }

  // ---------- tools ----------
  function setTool(t) { tool = t; document.querySelector('main').classList.toggle('tl', t !== 'sel'); hover = null; cv.style.cursor = ''; draft = []; document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t)); ctl.enabled = true; drawDraft(); const p = $('toolOpts'); if (p) toolOpts(); }
  const dedupe = a => a.filter((p, i) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .01).map(p => [...p]);
  function finishDraft() {
    if (tool === 'wall' && draft.length > 1) { /* walls already added per click */ }
    if (tool === 'mep' && dedupe(draft).length > 1) { commit(); const it = { id: nid('m'), type: 'mep', sys: sysKey, size: +($('mepSize') || {}).value || LIB.systems[sysKey].size, z: curSysZ(), pts: dedupe(draft) }; if ($('mepCab')) it.cab = $('mepCab').value; S.items.push(it); sel = it.id; props(); }
    if (tool === 'room' && rShape === 'free') { const P = dedupe(draft); if (P.length > 1 && same(P[0], P[P.length - 1])) P.pop(); if (P.length > 2) { if (G.cross(P)) toast('เส้นห้องตัดกันเอง วาดใหม่อีกครั้ง'); else if (Math.abs(G.sarea(P)) > .1) { commit(); const it = addRoom(P, 'free', ($('roomWalls') || {}).checked); sel = it.id; props(); } } }
    draft = []; rebuild();
  }
  function click(e) {
    const p = toolPt(e);
    if (tool === 'sel') { const id = pick(e); if ((e.shiftKey || e.ctrlKey || e.metaKey) && id) { const k = new Set(picked().map(i => i.id)); k.has(id) ? k.delete(id) : k.add(id); choose([...k]); } else { sel = id; multi.clear(); rebuild(); props(); } return; }
    if (!p) return;
    if (tool === 'cal') { const q = groundPt(e, false); draft.push(q); if (draft.length === 2) { const [a, b] = draft, f = calCb; draft = []; setTool('sel'); f && f(Math.hypot(a[0] - b[0], a[1] - b[1]), a, b); } else drawDraft(); return; }
    if (tool === 'meas') { const q = groundPt(e, !e.shiftKey); if (draft.length > 1) draft = []; draft.push(q); if (draft.length > 1 && ($('msK') || {}).checked && !same(draft[0], q, .02)) { commit(); S.items.push({ id: nid('q'), type: 'dim', x1: draft[0][0], y1: draft[0][1], x2: q[0], y2: q[1], z: .05 }); rebuild(); } else drawDraft(); return; }
    if (tool === 'note') { const s = (($('ntT') || {}).value || '').trim(); if (!s) { toast('พิมพ์ข้อความก่อน แล้วคลิกตำแหน่ง'); return; } commit(); const it = { id: nid('n'), type: 'note', x: p[0], y: p[1], z: 1.5, text: s }; S.items.push(it); sel = it.id; rebuild(); props(); return; }
    if (tool === 'wall') {
      if (draft.length > 2) { const q = groundPt(e, false); if (q && same(q, draft[0], Math.max(.35, (S.site.grid || .5) * .6))) { const a = draft[draft.length - 1], f = draft[0]; commit(); S.items.push({ id: nid('w'), type: 'wall', mat: wallKey, t: LIB.walls[wallKey].t, h: +($('wallH') || {}).value || S.site.H, x1: a[0], y1: a[1], x2: f[0], y2: f[1] }); const P = dedupe(draft); if (($('wallRm') || {}).checked && !G.cross(P)) { const m = G.set({}, P, 'free'), c = G.mid(m); if (!S.items.some(r => r.type === 'room' && G.in(r, ...c))) { const it = addRoom(P, 'free', false); sel = it.id; toast(`ปิดวงแล้ว สร้างพื้นห้อง ${r2(G.area(it))} ตร.ม.`); } } draft = []; rebuild(); props(); return; } }
      if (draft.length) { const a = draft[draft.length - 1]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) > .05) { commit(); const sp = LIB.walls[wallKey];
        S.items.push({ id: nid('w'), type: 'wall', mat: wallKey, t: sp.t, h: +($('wallH') || {}).value || S.site.H, x1: a[0], y1: a[1], x2: p[0], y2: p[1] }); } }
      draft.push(p); rebuild(); return;
    }
    if (tool === 'mep') { draft.push(p); drawDraft(); return; }
    if (tool === 'room') {
      hover = p; if (rShape === 'free') { const q = groundPt(e, false); if (draft.length > 2 && q && same(q, draft[0], Math.max(.35, (S.site.grid || .5) * .6))) { finishDraft(); return; } draft.push(p); drawDraft(); return; }
      if (!draft.length && !rNum('rW') && !rNum('rD')) { draft.push(p); drawDraft(); return; }
      const P = roomDraft(); draft = []; if (!P) { drawDraft(); return; }
      commit(); const it = addRoom(P.map(q => q.map(r2)), rShape, ($('roomWalls') || {}).checked);
      sel = it.id; rebuild(); props(); return;
    }
    if (tool === 'door' || tool === 'window') {
      const nw = nearestWall(groundPt(e, false)); if (!nw) { toast('คลิกให้ใกล้ผนัง (ไม่เกิน 1 ม.)'); return; }
      commit(); const isW = tool === 'window'; let w = +($('opW') || {}).value || (isW ? 1.2 : 0.9); const h = +($('opH') || {}).value || (isW ? 1.2 : 2.1);
      const len = wallLen(nw.w); if (w > len) { toast(`ผนังช่วงนี้ยาว ${r2(len)} ม. ปรับความกว้างให้พอดี`); w = r2(len); } const pos = Math.max(w / 2, Math.min(len - w / 2, Math.round(nw.pos / .05) * .05));
      const it = { id: nid('o'), type: 'open', kind: isW ? 'window' : 'door', wall: nw.w.id, pos: r2(pos), w, h, sill: isW ? (+($('opS') || {}).value || .9) : 0, fire: !!($('opF') || {}).checked, swing: swKey[tool] };
      S.items.push(it); sel = it.id; rebuild(); props(); return;
    }
    if (tool === 'eq') { const sp = LIB.items[eqKey]; if (!sp) return; commit(); const it = { id: nid('e'), type: 'eq', k: eqKey, x: p[0], y: p[1], z: newZ(), rot: prevRot }; toWall(it); S.items.push(it); used(eqKey); sel = it.id; rebuild(); props(); }
  }

  // ---------- ปากกา (Apple Pencil / stylus) ----------
  // ปากกา = เขียน เลือก ย้าย ไม่หมุนมุมมอง · นิ้ว = หมุน เลื่อน ซูม · ฝ่ามือที่วางบนจอขณะเขียนถูกตัดทิ้ง
  let penSeen = false, penId = null, penT = -1e4, palm = false, penDrag = false, ink = null, inkC = '#dc2626', inkW = 3, inkE = false; const touches = new Set(), cut = new Set(), inkMs = {}; try { penSeen = localStorage.getItem('build-pen') === '1'; } catch (x) {}
  const cap = (t, f) => host.addEventListener(t, f, { capture: true, passive: false }), PEN2 = ['wall', 'mep', 'room', 'meas', 'cal'];
  cap('pointerdown', e => { if (e.target !== cv) return;
    if (e.pointerType === 'pen') { if (!penSeen) { penSeen = true; try { localStorage.setItem('build-pen', '1'); } catch (x) {} } if (mq) mqEnd(false); if (dragging) endDrag(); ink = null; down = null; penId = e.pointerId; palm = touches.size > 0; still(); ctl.enabled = false; }
    else if (e.pointerType === 'touch') { touches.add(e.pointerId); if (penId !== null || palm || performance.now() - penT < 400) { cut.add(e.pointerId); e.stopImmediatePropagation(); } } });
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) cap(t, e => { if (e.pointerType !== 'touch') return; if (cut.has(e.pointerId) || palm) e.stopImmediatePropagation(); if (t !== 'pointermove') { touches.delete(e.pointerId); cut.delete(e.pointerId); if (!touches.size) palm = false; } });
  for (const t of ['touchstart', 'touchmove']) cap(t, e => { if (e.target === cv && (penId !== null || palm || cut.size || [...e.changedTouches].some(q => q.touchType === 'stylus'))) { e.preventDefault(); e.stopImmediatePropagation(); } });
  // หยุดแรงเฉื่อยของมุมมองทันทีที่ปากกาแตะ เส้นจะได้ไม่คลาด
  function still() { const p = cam.position.clone(), t = ctl.target.clone(), z = cam.zoom; ctl.enableDamping = false; ctl.update(); cam.position.copy(p); ctl.target.copy(t); cam.zoom = z; ctl.update(); ctl.enableDamping = true; }
  const penUp = e => { if (e.pointerId !== penId) return; penId = null; penT = performance.now(); penDrag = false; ctl.enabled = true; };
  // ---------- เขียนด้วยมือบนแบบ ----------
  const inkMat = c => inkMs[c] || (inkMs[c] = new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, side: THREE.DoubleSide }));
  function inkPt(e) { setMouse(e); const v = new THREE.Vector3(); if (!ray.ray.intersectPlane(ground, v)) return null; const x = v.x, y = -v.z, m = 30; return x < -m || y < -m || x > S.site.L + m || y > S.site.W + m ? null : [Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3]; }
  const inkWide = p => { const h = host.clientHeight || 1, u = cam === ortho ? (ortho.top - ortho.bottom) / ortho.zoom / h : 2 * Math.tan(persp.fov * Math.PI / 360) * cam.position.distanceTo(P3(p[0], p[1], 0)) / h; return Math.max(.004, Math.min(.6, Math.round(u * inkW * 1e3) / 1e3)); };
  function thin(P, t) { if (P.length < 3) return P; const a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0; for (let i = 1; i < P.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - P[i][1]) - (a[0] - P[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } } return m > t ? [...thin(P.slice(0, k + 1), t).slice(0, -1), ...thin(P.slice(k), t)] : [a, b]; }
  function inkMesh(P, w, m) { const v = [], r = w / 2, tri = (...q) => q.forEach(p => v.push(p[0], .035, -p[1])); P.forEach((p, i) => { const q = P[i + 1], n = q && Math.hypot(q[0] - p[0], q[1] - p[1]); if (n) { const a = -(q[1] - p[1]) / n * r, b = (q[0] - p[0]) / n * r, A = [p[0] + a, p[1] + b], B = [p[0] - a, p[1] - b], C = [q[0] - a, q[1] - b], D = [q[0] + a, q[1] + b]; tri(A, B, C, A, C, D); } for (let k = 0; k < 8; k++) { const f = k * Math.PI / 4, g = f + Math.PI / 4; tri(p, [p[0] + r * Math.cos(f), p[1] + r * Math.sin(f)], [p[0] + r * Math.cos(g), p[1] + r * Math.sin(g)]); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const me = new THREE.Mesh(g, m); me.renderOrder = 8; return me; }
  function inkErase(e) { const q = cv.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top, near = i => { const R = i.pts.map(p => scrPt(P3(p[0], p[1], 0))); return R.some((a, k) => { const b = R[k + 1] || a, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < 12; }); }, hit = S.items.filter(i => i.type === 'ink' && near(i)); if (!hit.length) return; if (!ink.done) { commit(); ink.done = 1; } S.items = S.items.filter(i => !hit.includes(i)); rebuild(); }
  function inkDown(e) { ink = { id: e.pointerId, P: [], e: inkE || e.button === 5 }; ctl.enabled = false; try { cv.setPointerCapture(e.pointerId); } catch (x) {} inkMove(e); }
  function inkMove(e) { if (ink.e) { inkErase(e); return; } const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of L.length ? L : [e]) { const p = inkPt(q), l = ink.P[ink.P.length - 1]; if (!p) continue; if (!ink.w) ink.w = inkWide(p); if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > ink.w * .3) ink.P.push(p); } if (ink.P.length) { if (ink.m) { helpers.remove(ink.m); ink.m.geometry.dispose(); } helpers.add(ink.m = inkMesh(ink.P, ink.w, inkMat(inkC))); } }
  function inkUp(go) { const k = ink; ink = null; ctl.enabled = true; if (k.m) { helpers.remove(k.m); k.m.geometry.dispose(); } if (!go || k.e || !k.P.length) return; const P = thin(k.P, k.w * .3); if (P.length < 2) P.push([P[0][0] + .001, P[0][1]]); commit(); S.items.push({ id: nid('k'), type: 'ink', pts: P, c: inkC, w: k.w }); rebuild(); }

  // pointer handling: click vs orbit, drag move of selected eq/room
  let down = null, dragging = null, mq = null; const mqEl = document.createElement('div'); mqEl.className = 'mq'; mqEl.hidden = true; host.appendChild(mqEl);
  function choose(ids) { multi.clear(); if (ids.length === 1) sel = ids[0]; else { sel = null; ids.forEach(i => multi.add(i)); } rebuild(); props(); }
  // จำตำแหน่งเดิมไว้ แล้วเลื่อน/หมุนจากค่าเดิมทุกครั้ง ค่าจึงไม่คลาดสะสม
  function snap0(L) { const m = new Set(L); L.forEach(i => { if (i.type === 'room') ownWalls(i, G.pts(i)).filter(w => w.room === i.id).forEach(w => m.add(w)); }); return [...m].filter(i => i.type !== 'open').map(i => [i, JSON.parse(JSON.stringify(i))]); }
  function xform(Z, f, deg) { for (const [i, o] of Z) { if (i.type === 'eq') { [i.x, i.y] = f([o.x, o.y]).map(r2); if (deg !== undefined) { i.rot = (((o.rot || 0) + deg) % 360 + 360) % 360; i.fr = 1; } } else if (i.type === 'note') [i.x, i.y] = f([o.x, o.y]).map(r2); else if (i.type === 'room') { if (deg === undefined) [i.x, i.y] = f([o.x, o.y]).map(r2); else G.set(i, G.pts(o).map(p => f(p).map(r2)), !o.poly ? deg % 90 ? 'free' : 'rect' : o.shape === 'circle' || o.shape === 'oval' && deg % 90 === 0 ? o.shape : 'free'); } else if (i.type === 'wall' || i.type === 'dim') { [i.x1, i.y1] = f([o.x1, o.y1]).map(r2); [i.x2, i.y2] = f([o.x2, o.y2]).map(r2); } else if (i.type === 'ink') i.pts = o.pts.map(p => f(p).map(v => Math.round(v * 1e3) / 1e3)); else if (i.type === 'mep') { i.pts = o.pts.map(p => [...f(p).map(r2), ...p.slice(2)]); if (o.drops) i.drops = o.drops.map(q => [...f(q).map(r2), ...q.slice(2)]); } } }
  const mover = (Z, dx, dy) => xform(Z, p => [p[0] + dx, p[1] + dy]);
  function turner(Z, c, a) { const t = -a * Math.PI / 180, C = Math.cos(t), N = Math.sin(t); xform(Z, p => [c[0] + (p[0] - c[0]) * C - (p[1] - c[1]) * N, c[1] + (p[0] - c[0]) * N + (p[1] - c[1]) * C], a); } // a = องศาตามเข็ม
  function bake(L) { L.forEach(i => { if (i.type === 'eq' && !i.fr) { const s = LIB.items[i.k]; i.rot = ((i.rot || 0) + backFlip(i, i.w ?? s.w, i.d ?? s.d)) % 360; i.fr = 1; } }); }
  function ptsOf(i) { if (i.type === 'eq') { const s = LIB.items[i.k], w = (i.w ?? s.w) / 2, d = (i.d ?? s.d) / 2, t = -(i.rot || 0) * Math.PI / 180, c = Math.cos(t), n = Math.sin(t); return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [i.x + u * c - v * n, i.y + u * n + v * c]); } if (i.type === 'room') return G.pts(i); if (i.type === 'wall' || i.type === 'dim') return [[i.x1, i.y1], [i.x2, i.y2]]; if (i.type === 'mep' || i.type === 'ink') return i.pts.map(p => [p[0], p[1]]); if (i.type === 'note') return [[i.x, i.y]]; if (i.type === 'open') { const D = openDims(i); return D ? D.h[1] : []; } return []; }
  function bbox(L) { const P = L.flatMap(ptsOf), X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }
  // ปุ่มหมุน: วงสีชมพูเหนือชิ้นที่เลือก
  function rotH() { const L = picked().filter(i => i.type !== 'open'); if (!L.length || L.length === 1 && L[0].type !== 'eq' || dragging && !dragging.rot) return null; if (L.length === 1) { const i = L[0], s = LIB.items[i.k], z0 = i.z ?? s.z, z = (cutWalls && z0 > 1.5 ? .05 : z0) + Math.min(i.h ?? s.h, 1), a = ((i.rot || 0) + backFlip(i, i.w ?? s.w, i.d ?? s.d)) * Math.PI / 180, q = camDist(P3(i.x, i.y, z)) * .055, l = (i.d ?? s.d) / 2; return { c: [i.x, i.y], z, a: P3(i.x + Math.sin(a) * l, i.y + Math.cos(a) * l, z), p: P3(i.x + Math.sin(a) * (l + q), i.y + Math.cos(a) * (l + q), z) }; }
    const b = dragging ? dragging.b : bbox(L), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], z = .1, l = (b[3] - b[1]) / 2, q = camDist(P3(c[0], b[3], z)) * .055, t = (dragging ? dragging.a : 0) * Math.PI / 180, at = k => P3(c[0] + Math.sin(t) * k, c[1] + Math.cos(t) * k, z); return { c, z, b, a: at(l), p: at(l + q) }; }
  const scrPt = v => { const q = cv.getBoundingClientRect(), p = v.clone().project(cam); return [(p.x + 1) / 2 * q.width, (1 - p.y) / 2 * q.height, p.z]; };
  function hitRot(e) { const h = rotH(); if (!h) return null; const q = cv.getBoundingClientRect(), p = scrPt(h.p); return Math.hypot(p[0] + q.left - e.clientX, p[1] + q.top - e.clientY) < (e.pointerType === 'touch' ? 24 : 14) ? h : null; }
  // ลากคลุม: ซ้ายไปขวา = ต้องอยู่ในกรอบทั้งชิ้น · ขวาไปซ้าย = แตะกรอบก็เลือก
  function inBox(x0, y0, x1, y1, cross) { const vis = zoneVis(), P = ([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1, cut = (a, b) => { let t0 = 0, t1 = 1; for (const [p, q] of [[a[0] - b[0], a[0] - x0], [b[0] - a[0], x1 - a[0]], [a[1] - b[1], a[1] - y0], [b[1] - a[1], y1 - a[1]]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } return t0 <= t1; };
    return S.items.filter(i => { if (!vis(i)) return false; const g = ptsOf(i); if (!g.length) return false; const sp = LIB.items[i.k], z = i.type === 'eq' ? i.z ?? sp.z : i.type === 'mep' ? i.z : i.type === 'open' ? i.sill || 0 : i.type === 'room' ? .02 : 0, h = cutWalls ? 0 : i.type === 'eq' ? i.h ?? sp.h : i.type === 'wall' || i.type === 'open' ? i.h : 0, zb = cutWalls && z > 1.5 ? .05 : z, R = (h > .05 ? [zb, zb + h] : [zb]).map(q => g.map(p => scrPt(P3(p[0], p[1], q)))); if (R.flat().some(p => p[2] > 1 || p[2] < -1)) return false; if (R.flat().every(P)) return true; if (!cross) return false; const cl = i.type === 'eq' || i.type === 'room'; return R.some(q => q.some((p, j) => { const n = q[j + 1] || cl && q[0]; return P(p) || n && cut(p, n); })) || R.length > 1 && R[0].some((p, j) => cut(p, R[1][j])); }).map(i => i.id); }
  function mqDraw(e) { const q = cv.getBoundingClientRect(), a = mq, x = e.clientX - q.left, y = e.clientY - q.top; a.x1 = x; a.y1 = y; const w = Math.abs(x - a.x0), h = Math.abs(y - a.y0); mqEl.hidden = w + h < 8; mqEl.classList.toggle('cr', x < a.x0); mqEl.style.cssText = `left:${Math.min(x, a.x0)}px;top:${Math.min(y, a.y0)}px;width:${w}px;height:${h}px`; }
  const mqStart = e => { const q = cv.getBoundingClientRect(); mq = { x0: e.clientX - q.left, y0: e.clientY - q.top, id: e.pointerId, add: e.ctrlKey || e.metaKey }; ctl.enabled = false; try { cv.setPointerCapture(e.pointerId); } catch (x) {} };
  function mqEnd(go) { const a = mq; mq = null; mqEl.hidden = true; ctl.enabled = true; if (!go || a.x1 === undefined || Math.abs(a.x1 - a.x0) + Math.abs(a.y1 - a.y0) < 8) return false; const cr = a.x1 < a.x0; let L = inBox(Math.min(a.x0, a.x1), Math.min(a.y0, a.y1), Math.max(a.x0, a.x1), Math.max(a.y0, a.y1), cr); if (a.add) L = [...new Set([...picked().map(i => i.id), ...L])]; const W = new Set(L); L = L.filter(k => { const i = S.items.find(q => q.id === k); return i.type !== 'open' || !W.has(i.wall); }); if (tool === 'box') setTool('sel'); choose(L); toast(L.length ? `เลือก ${L.length} ชิ้น` : 'ไม่มีชิ้นงานในกรอบ'); return true; }
  const AIRT = new Set(['diff', 'hepab', 'ffu', 'grille']);
  function startMove(e, L, pt) { const lvl = pt ? pt.y : 0, p = groundPt(e, false, lvl); if (!p) return; const Z = snap0(L), tail = []; if (L.length === 1 && L[0].type === 'eq' && AIRT.has(L[0].k)) { const q = L[0], s = LIB.items[q.k], R = Math.max(q.w ?? s.w, q.d ?? s.d) / 2 + .1; for (const m of S.items) if (m.type === 'mep' && ['sa', 'ra', 'ea'].includes(m.sys)) for (const j of [0, m.pts.length - 1]) if (Math.hypot(m.pts[j][0] - q.x, m.pts[j][1] - q.y) < R) { const a = m.pts[j]; m.pts.forEach((v, n) => sameP(v, a) && tail.push([m, n, v[0], v[1]])); } } dragging = { Z, tail, lvl, p0: p, step: Z.some(([i]) => i.type === 'room' || i.type === 'wall') ? S.site.grid || .5 : .05, moved: false }; ctl.enabled = false; }
  cv.addEventListener('pointerdown', e => {
    if (e.isPrimary === false) { if (ink) inkUp(false); if (mq) mqEnd(false); down = null; return; } const pen = e.pointerType === 'pen'; if (fx.pres) return;
    down = { x: e.clientX, y: e.clientY, t: Date.now() }; if (tool === 'ink') { if ((e.button === 0 || pen) && !(e.pointerType === 'touch' && penSeen)) inkDown(e); return; } if (e.button !== 0) return;
    if (pen && PEN2.includes(tool) && !(tool === 'room' && rShape === 'free') && (!draft.length || tool === 'meas' && draft.length > 1)) { penDrag = true; click(e); return; }
    if (tool === 'box') { mqStart(e); return; } if (tool !== 'sel') return;
    const h = hitHandle(e); if (h) { const it = S.items.find(i => i.id === sel); dragging = h.pipe ? { h, it, pipe: 1, P0: it.pts.map(p => [...p]), J: h.mid ? null : joints(it, h.i), lvl: h.z, moved: false } : { h, it, P0: G.pts(it), lvl: 0, moved: false }; ctl.enabled = false; return; }
    const rt = hitRot(e); if (rt) { const L = picked(); dragging = { rot: rt, L, one: L.length === 1, lvl: rt.z, b: rt.b, a: 0, moved: false }; ctl.enabled = false; return; }
    if (e.shiftKey) { mqStart(e); return; }
    let id = pick(e), pt = pick.pt; if (sel && !isS(id) && id && pick.sel) { const q = S.items.find(i => i.id === sel); if (q && q.type === 'eq') { id = pick.sel.object.userData.id; pt = pick.sel.point; } } const it = S.items.find(i => i.id === id); // ชิ้นที่เลือกอยู่ลากได้แม้มีท่อบังอยู่ด้านบน if (e.ctrlKey || e.metaKey) { if (cam === ortho || pen) mqStart(e); return; }
    if (it && isS(id) && (multi.size || ['eq', 'room', 'note', 'mep', 'dim', 'ink'].includes(it.type))) { startMove(e, multi.size ? picked() : [it], pt); return; }
    if (e.pointerType === 'touch' && penSeen) return;
    if (cam === ortho || pen) { if (it && ['eq', 'note', 'ink'].includes(it.type)) { sel = id; multi.clear(); rebuild(); props(); startMove(e, [it], pt); } else mqStart(e); }
  });
  cv.addEventListener('pointermove', e => {
    if (ink) { if (e.pointerId === ink.id) inkMove(e); return; } if (tool === 'ink') return;
    if (mq) { if (e.pointerId === mq.id) mqDraw(e); return; }
    if (dragging) { const D = dragging; if (!D.moved && !D.h && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return; const p = groundPt(e, !!D.h && !D.pipe && !e.shiftKey, D.lvl); if (!p) return; if (!D.moved) { commit(); D.moved = true; if (D.rot) { bake(D.L); D.Z = snap0(D.L); } }
      if (D.pipe) { const it = D.it, h = D.h, k = e.shiftKey ? .01 : .05; let q = [r2(Math.round(p[0] / k) * k), r2(Math.round(p[1] / k) * k)]; const N = D.P0.filter((_, j) => h.mid ? j === h.i || j === h.i + 1 : !sameP(D.P0[j], D.P0[h.i])); if (!e.shiftKey) for (const n of N) for (const c of [0, 1]) if (Math.abs(q[c] - n[c]) < .12) q[c] = n[c]; if (h.mid) { const a = D.P0[h.i]; it.pts = [...D.P0.slice(0, h.i + 1), a.length > 2 ? [q[0], q[1], r2(h.z)] : q, ...D.P0.slice(h.i + 1)].map(v => [...v]); } else D.J.forEach(([m, j]) => { m.pts[j][0] = q[0]; m.pts[j][1] = q[1]; }); rebuild(); $('draftInfo').textContent = `จุดท่อ ${q[0].toFixed(2)}, ${q[1].toFixed(2)} ม. · กด Shift ค้างเพื่อเลื่อนละเอียด`; return; }
      if (D.h) { const P = D.P0.map(q => [...q]), h = D.h; if (h.mid) P.splice(h.i + 1, 0, p); else P[h.i] = p; const Q = dedupe(P); if (Q.length > 2 && Math.abs(G.sarea(Q)) > .2 && !G.cross(Q)) { G.set(D.it, Q, 'free'); rebuild(); } return; }
      if (D.rot) { const c = D.rot.c, k = e.shiftKey ? 1 : 15; let a = Math.atan2(p[0] - c[0], p[1] - c[1]) * 180 / Math.PI; if (D.one) a = Math.round(a / k) * k - (D.Z[0][1].rot || 0); else a = Math.round(a / k) * k; D.a = a; turner(D.Z, c, a); rebuild(); $('draftInfo').textContent = `หมุน ${Math.round(D.one ? D.L[0].rot : (a + 360) % 360)}° · กด Shift ค้างเพื่อหมุนละเอียด`; return; }
      const k = e.shiftKey ? .01 : D.step, dx = Math.round((p[0] - D.p0[0]) / k) * k, dy = Math.round((p[1] - D.p0[1]) / k) * k; mover(D.Z, dx, dy); (D.tail || []).forEach(([m, n, x, y]) => { m.pts[n][0] = r2(x + dx); m.pts[n][1] = r2(y + dy); }); rebuild(); $('draftInfo').textContent = `เลื่อน ${r2(dx).toFixed(2)}, ${r2(dy).toFixed(2)} ม.`; return; }
    if (tool !== 'sel' && tool !== 'box') { hover = toolPt(e); drawDraft(); }
    else if (e.pointerType === 'mouse' && !e.buttons) cv.style.cursor = tool === 'box' ? 'crosshair' : hitRot(e) ? 'grab' : hitHandle(e) ? 'move' : '';
  });
  const endDrag = () => { const D = dragging; dragging = null; ctl.enabled = true; if (D.moved) { down = null; if (D.pipe) { } else if (D.h) refit(D.it, D.P0); else if (!D.rot && D.Z && D.Z.length === 1 && D.Z[0][0].type === 'eq') toWall(D.Z[0][0]); rebuild(); props(); } else if (D.h || D.rot) down = null; };
  cv.addEventListener('pointerup', e => {
    if (ink) { if (e.pointerId === ink.id) { inkUp(true); down = null; penUp(e); } return; } const pen = e.pointerType === 'pen', pd = penDrag; penUp(e);
    if (mq) { if (mqEnd(true)) { down = null; return; } if (tool === 'box') { down = null; return; } }
    if (dragging) { endDrag(); if (!down) return; }
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (pen && tool !== 'sel' && tool !== 'box') { if (!pd) click(e); else if (moved >= 10) { click(e); if (tool === 'wall' || tool === 'mep') finishDraft(); } return; }
    if (moved < (pen ? 10 : 6) && e.button === 0) click(e);
  });
  cv.addEventListener('pointercancel', e => { if (ink) inkUp(false); penUp(e); if (mq) mqEnd(false); if (dragging) endDrag(); down = null; });
  cv.addEventListener('dblclick', e => { if (tool === 'wall' || tool === 'mep' || tool === 'room' && rShape === 'free') finishDraft(); if (tool === 'sel') { const h = hitHandle(e), r = S.items.find(i => i.id === sel); if (h && h.pipe) { if (!h.mid) { const a = r.pts[h.i], Q = r.pts.filter(p => !sameP(p, a)); if (Q.length > 1) { commit(); r.pts = Q; rebuild(); props(); toast('ลบจุดท่อแล้ว'); } else toast('ท่อต้องมีอย่างน้อย 2 จุด'); } } else if (h && !h.mid) { const P = G.pts(r); if (P.length > 3) { commit(); P.splice(h.i, 1); reshape(r, P, 'free'); rebuild(); props(); toast('ลบมุมแล้ว'); } } } });
  cv.addEventListener('pointerleave', () => { hover = null; drawDraft(); });
  addEventListener('keydown', e => { if (fx.pres) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === 'Escape') { if (tool === 'cal') setTool('sel'); else if (draft.length && tool === 'room') { draft = []; drawDraft(); } else if (draft.length) finishDraft(); else if (tool === 'sel' && (sel || multi.size)) choose([]); else setTool('sel'); }
    if (e.key === 'PageUp' || e.key === 'PageDown') { const d = e.key === 'PageUp' ? .1 : -.1, it = S.items.find(i => i.id === sel); if (tool === 'eq') { eqZ = r2(newZ() + d); if ($('eqZ')) $('eqZ').value = eqZ; drawDraft(); e.preventDefault(); } else if (it && (it.type === 'eq' || it.type === 'mep')) { commit(); setZ(it, zOf(it) + d); e.preventDefault(); } }
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) focusSel();
    if (e.key === 'Enter') finishDraft();
    if ((e.key === 'Delete' || e.key === 'Backspace') && (sel || multi.size)) { delSel(); e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? doRedo() : doUndo(); e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { doRedo(); e.preventDefault(); }
    if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) { if (tool === 'eq') { prevRot = (prevRot + 90) % 360; drawDraft(); } else rotSel(e.shiftKey ? -90 : 90); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { const v = zoneVis(); setTool('sel'); choose(S.items.filter(i => i.type !== 'open' && v(i)).map(i => i.id)); e.preventDefault(); }
    if (/^Arrow/.test(e.key) && tool === 'sel' && (sel || multi.size)) { const Z = snap0(picked()), k = e.shiftKey ? .5 : .05; if (Z.length) { commit(); mover(Z, e.key === 'ArrowLeft' ? -k : e.key === 'ArrowRight' ? k : 0, e.key === 'ArrowDown' ? -k : e.key === 'ArrowUp' ? k : 0); rebuild(); props(); } e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && (sel || multi.size)) { dupSel(); e.preventDefault(); }
  });
  function delMulti() { const L = picked(), k = new Set(L.map(i => i.id)); commit(); S.items = S.items.filter(i => !k.has(i.id) && !(i.type === 'open' && k.has(i.wall))); choose([]); toast(`ลบ ${L.length} ชิ้น · กดย้อนเพื่อคืน`); }
  function dupMulti() { const L = picked(), k = new Set(L.map(i => i.id)), A = [...L, ...S.items.filter(i => i.type === 'open' && k.has(i.wall) && !k.has(i.id))].filter(i => i.type !== 'open' || k.has(i.wall)), id = {}; if (!A.length) return; commit(); const N = A.map(i => { const c = JSON.parse(JSON.stringify(i)); id[i.id] = c.id = nid(i.id[0]); S.items.push(c); return c; }); N.forEach(c => { if (c.type === 'open') c.wall = id[c.wall]; if (c.room) { if (id[c.room]) c.room = id[c.room]; else delete c.room; } }); mover(N.filter(c => c.type !== 'open').map(c => [c, JSON.parse(JSON.stringify(c))]), 1, -1); choose(N.filter(c => c.type !== 'open').map(c => c.id)); }
  // หมุนชิ้นที่เลือก (องศาตามเข็ม)
  function rotSel(a = 90) { const L = picked(); if (L.length === 1 && L[0].type === 'room') { rotRoom(L[0], -a); return; } if (L.length === 1 && L[0].type !== 'eq' || !L.length) return; commit(); bake(L); const b = bbox(L.filter(i => i.type !== 'open')), c = L.length === 1 ? [L[0].x, L[0].y] : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; turner(snap0(L), c, a); rebuild(); props(); }
  function delSel() { if (multi.size) { delMulti(); return; } const it = S.items.find(i => i.id === sel); if (!it) return; commit(); S.items = S.items.filter(i => i.id !== sel && !(i.type === 'open' && i.wall === sel)); sel = null; multi.clear(); rebuild(); props(); }
  function rotRoom(r, a) { commit(); const t = a * Math.PI / 180, cx = r.x + r.w / 2, cy = r.y + r.d / 2, c = Math.cos(t), s = Math.sin(t), P = G.pts(r).map(p => [r2(cx + (p[0] - cx) * c - (p[1] - cy) * s), r2(cy + (p[0] - cx) * s + (p[1] - cy) * c)]); reshape(r, P, r.poly ? r.shape === 'circle' ? 'circle' : r.shape === 'oval' && a % 90 === 0 ? 'oval' : 'free' : a % 90 ? 'free' : 'rect'); rebuild(); props(); }
  function dupSel() { if (multi.size) { dupMulti(); return; } const it = S.items.find(i => i.id === sel); if (!it || it.type === 'open') return; commit(); const c = JSON.parse(JSON.stringify(it)); c.id = nid(it.id[0]);
    if ('x' in c) { c.x += 1; c.y -= 1; } if (c.type === 'wall' || c.type === 'dim') { c.x1 += .5; c.x2 += .5; } if (c.type === 'mep') c.pts = c.pts.map(([x, ...q]) => [x + .5, ...q]); S.items.push(c); sel = c.id; rebuild(); props(); }

  // ---------- properties panel ----------
  const FIELDS = {
    wall: [['mat', 'วัสดุ', 'wallsel'], ['t', 'หนา (ม.)'], ['h', 'สูง (ม.)'], ['x1', 'x1'], ['y1', 'y1'], ['x2', 'x2'], ['y2', 'y2']],
    open: [['kind', 'ชนิด', 'opsel'], ['w', 'กว้าง (ม.)'], ['h', 'สูง (ม.)'], ['sill', 'ขอบล่าง (ม.)'], ['pos', 'ระยะจากต้นผนัง (ม.)'], ['fire', 'ประตูทนไฟ', 'chk'], ['swing', 'แบบ', 'swsel'], ['label', 'ชื่อ/รหัส', 'text']],
    room: [['name', 'ชื่อห้อง', 'text'], ['cls', 'ประเภท', 'roomsel'], ['x', 'x'], ['y', 'y'], ['w', 'กว้าง (ม.)'], ['d', 'ยาว (ม.)'], ['h', 'สูงฝ้า (ม.)'], ['lux', 'เป้าหมาย lux'], ['mf', 'ค่าบำรุงรักษาแสง (MF)'], ['temp', 'อุณหภูมิ (°C)', 'text'], ['lv', 'ระดับพื้น (ม.)']],
    eq: [['label', 'ชื่อ/รหัส', 'text'], ['k', 'ชนิดอุปกรณ์', 'ksel'], ['x', 'x'], ['y', 'y'], ['rot', 'หมุน (°)'], ['w', 'กว้าง'], ['d', 'ลึก'], ['h', 'สูง'], ['lm', 'ลูเมน (โคม)'], ['beam', 'มุมลำแสง (°)'], ['off', 'ปิดไฟดวงนี้', 'chk'], ['cfm', 'ปริมาณลม (CFM)'], ['btu', 'ความเย็น (BTU/ชม.)'], ['load', 'โหลด (kW)'], ['qty', 'จำนวน (นับ BOQ)']],
    mep: [['sys', 'ระบบ', 'syssel'], ['size', 'ขนาด/กว้าง (มม.)'], ['dh', 'สูงท่อ (มม.)'], ['rd', 'ท่อลมกลม', 'chk'], ['flex', 'ท่ออ่อน', 'chk'], ['cab', 'สายในราง', 'cabsel'], ['nohg', 'ไม่แสดงขาแขวน', 'chk'], ['drop', 'ต่อลงปลายทาง', 'chk'], ['dropTo', 'ลงถึงระดับ (ม.)'], ['label', 'หมายเหตุ', 'text']]
  };
  const ST = { new: { name: 'งานใหม่' }, exist: { name: 'ของเดิม' }, mod: { name: 'ปรับปรุง/ย้าย' }, demo: { name: 'รื้อถอน' } };
  for (const k in FIELDS) FIELDS[k].push(['st', 'สถานะงาน', 'stsel']);
  for (const k of ['wall', 'open', 'room', 'eq', 'mep']) FIELDS[k].push(['dim', 'มาร์คระยะค้างไว้', 'chk']); FIELDS.ink = [['w', 'ความหนาเส้น (ม.)']]; FIELDS.dim = [['text', 'ข้อความ', 'text'], ['z', 'ระดับเส้น (ม.)'], ['x1', 'x1'], ['y1', 'y1'], ['x2', 'x2'], ['y2', 'y2']];
  FIELDS.note = [['text', 'ข้อความ', 'text'], ['z', 'ระดับป้าย (ม.)'], ['x', 'x'], ['y', 'y']];
  const opts = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v.name)}</option>`).join('');
  function multiProps(el) { const L = picked(), n = {}, T = { wall: 'ผนัง', open: 'ประตู/หน้าต่าง', room: 'ห้อง', eq: 'อุปกรณ์', mep: 'ท่อ/ราง', note: 'โน้ต', dim: 'เส้นบอกระยะ' }; L.forEach(i => n[i.type] = (n[i.type] || 0) + 1); const Z = L.filter(i => i.type === 'eq' || i.type === 'mep'), Q = L.filter(i => i.type === 'eq');
    el.innerHTML = `<h3>เลือก ${L.length} ชิ้น</h3><p class="note">${Object.entries(n).map(([k, v]) => `${T[k]} ${v}`).join(' · ')}</p><div class="row"><button data-a="-90">หมุน -90°</button><button data-a="90">หมุน 90°</button><button data-a="-15">-15°</button><button data-a="15">15°</button></div><div class="pf"><label>เลื่อนแนวนอน (ม.)<input id="mX" type="number" step="0.05" value="0"></label><label>เลื่อนแนวตั้ง (ม.)<input id="mY" type="number" step="0.05" value="0"></label>${Z.length ? '<label>ความสูงจากพื้น (ม.)<input id="mZ" type="number" step="0.05" placeholder="คงเดิม"></label>' : ''}<label>สถานะงาน<select id="mS"><option value="">คงเดิม</option>${opts(ST, '')}</select></label></div>${Q.length > 1 ? '<h3 class="sh">จัดอุปกรณ์</h3><div class="row"><button data-al="y">เรียงแนวนอน</button><button data-al="x">เรียงแนวตั้ง</button><button data-al="d">ระยะห่างเท่ากัน</button></div>' : ''}<div class="row"><button id="pDup">ทำซ้ำ</button><button id="pDel" class="dang">ลบ</button><button id="mNo">ยกเลิกเลือก</button></div><p class="note">ลากชิ้นใดชิ้นหนึ่งเพื่อย้ายทั้งกลุ่ม · ลากวงสีชมพูเพื่อหมุน · ลูกศรเลื่อนทีละ 5 ซม. · Ctrl+คลิกเพิ่ม/เอาออก</p>`;
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => rotSel(+b.dataset.a)); for (const k of ['mX', 'mY']) $(k).onchange = () => { const v = parseFloat($(k).value); if (!v) return; commit(); mover(snap0(L), k === 'mX' ? v : 0, k === 'mY' ? v : 0); rebuild(); props(); }; if ($('mZ')) $('mZ').onchange = e => { const v = parseFloat(e.target.value); if (!isFinite(v)) return; commit(); Z.forEach(i => lift(i, v)); rebuild(); }; $('mS').onchange = e => { const v = e.target.value; if (!v) return; commit(); L.forEach(i => { if (v === 'new') delete i.st; else i.st = v; }); rebuild(); };
    el.querySelectorAll('[data-al]').forEach(b => b.onclick = () => { const k = b.dataset.al; commit(); if (k === 'd') { const X = Q.map(i => i.x), Y = Q.map(i => i.y), a = Math.max(...X) - Math.min(...X) >= Math.max(...Y) - Math.min(...Y) ? 'x' : 'y', O = [...Q].sort((p, q) => p[a] - q[a]), lo = O[0][a], hi = O[O.length - 1][a]; O.forEach((i, j) => { i[a] = r2(lo + (hi - lo) * j / (O.length - 1)); }); } else { const m = r2(Q.reduce((s, i) => s + i[k], 0) / Q.length); Q.forEach(i => { i[k] = m; }); } rebuild(); }); $('pDup').onclick = dupMulti; $('pDel').onclick = delMulti; $('mNo').onclick = () => choose([]); }
  // ---------- สรุปพื้นที่ ----------
  function areaHtml() { const L = S.items.filter(i => i.st !== 'demo'), R = L.filter(i => i.type === 'room'), o = L.filter(i => i.type === 'open'), wn = o.filter(i => i.kind === 'window'), dr = o.filter(i => i.kind !== 'window'), W = L.filter(i => i.type === 'wall'), tr = L.filter(i => i.type === 'mep' && LIB.isTray(i.sys)), sm = (a, f) => a.reduce((s, i) => s + f(i), 0), oa = i => i.w * i.h, row = (n, q, v) => `<tr><td>${n}</td><td class="n">${q}</td><td class="n"><b>${v}</b></td></tr>`, fl = {}; R.forEach(r => { if (r.floor && r.floor !== 'room') fl[r.floor] = (fl[r.floor] || 0) + G.area(r); }); if (!R.length && !W.length && !o.length && !tr.length) return ''; return `<h3>สรุปพื้นที่ (ตร.ม.)</h3><table class="ar">${R.length ? row('ห้องรวม', R.length + ' ห้อง', fmt(sm(R, G.area), 2)) : ''}${Object.entries(fl).map(([k, v]) => row('· พื้น ' + esc(k === 'col' ? 'สีเลือกเอง' : LIB.floors[k].name), '', fmt(v, 2))).join('')}${W.length ? row('ผนังสุทธิ', fmt(sm(W, wallLen), 1) + ' ม.', fmt(sm(W, w => wallLen(w) * w.h) - sm(o, oa), 2)) : ''}${wn.length ? row('หน้าต่าง', wn.length + ' ชุด', fmt(sm(wn, oa), 2)) : ''}${dr.length ? row('ประตู/ช่องเปิด', dr.length + ' ชุด', fmt(sm(dr, oa), 2)) : ''}${tr.length ? row('รางไฟ', fmt(sm(tr, mepLen), 2) + ' ม.', fmt(sm(tr, t => mepLen(t) * (t.size || 300) / 1000), 2)) : ''}</table>`; }
  const swatch = (cur, at) => `<div class="fsw" role="group" aria-label="ผิวพื้น">${Object.entries(LIB.floors).map(([k, f]) => `<button ${at}="${k}" aria-pressed="${k === (cur || 'room')}" title="${esc(f.name)}"><i style="${f.c === undefined ? 'background:linear-gradient(135deg,#e5e7eb,#cffafe 50%,#ffd6e0)' : `background:url(${BMD.floorTex(k).url}) center/${f.k === 'cloud' || f.k === 'gloss' || f.w > 2 ? 'cover' : '64px'}`}"></i><span>${esc(f.name)}</span></button>`).join('')}<button ${at}="col" aria-pressed="${cur === 'col'}"><i style="background:conic-gradient(#e66,#ec6,#6c9,#69d,#a6d,#e66)"></i><span>เลือกสีเอง</span></button></div>`;
  const shapeBtns = (cur, at, no) => `<div class="shp" role="group" aria-label="รูปทรงห้อง">${Object.entries(G.shapes).filter(([k]) => k !== no).map(([k, s]) => { const w = 24, d = s.ar ? 24 * s.ar : 18, P = s.f ? s.f(w, d) : [[2, 3], [13, 0], [24, 7], [17, 18], [6, 15]]; return `<button ${at}="${k}" aria-pressed="${k === cur}"><svg viewBox="-2 -2 28 ${(s.f ? d : 18) + 4}" aria-hidden="true"><path d="M${P.map(p => `${p[0].toFixed(1)} ${((s.f ? d : 18) - p[1]).toFixed(1)}`).join('L')}Z"/></svg><span>${s.name}</span></button>`; }).join('')}</div>`;
  function props() {
    const el = $('props'); if (!el) return; const it = S.items.find(i => i.id === sel);
    if (multi.size > 1) { multiProps(el); return; }
    if (!it) { el.innerHTML = '<p class="note">เลือกชิ้นงานในโมเดลเพื่อแก้ไข · คลิกชิ้นที่เลือกแล้วลากเพื่อย้าย · ลากคลุมหลายชิ้นด้วยปุ่ม "คลุมเลือก" หรือกด Shift แล้วลาก · R หมุน · Del ลบ · Ctrl+D ทำซ้ำ · F ซูมไปที่ชิ้นที่เลือก</p>' + areaHtml(); return; }
    const sp = it.type === 'eq' ? LIB.items[it.k] : null;
    const title = { wall: 'ผนัง', open: it.kind === 'window' ? 'หน้าต่าง' : 'ประตู', room: 'ห้อง', eq: sp ? sp.name : 'อุปกรณ์', ink: 'ลายเส้นปากกา', mep: 'แนวท่อ/ราง', note: 'โน้ต', dim: 'เส้นบอกระยะ', ink: 'ลายเส้นปากกา' }[it.type];
    let len = ''; if (it.type === 'wall') len = ` · ยาว ${r2(wallLen(it))} ม.`; if (it.type === 'mep') len = ` · ยาว ${r2(mepLen(it))} ม.${LIB.isTray(it.sys) ? ` · ${r2(mepLen(it) * (it.size || 300) / 1000)} ตร.ม.` : ''}`; if (it.type === 'room') len = ` · ${r2(G.area(it))} ตร.ม. · รอบรูป ${r2(G.per(it))} ม.`; if (it.type === 'open') len = ` · ${r2(it.w * it.h)} ตร.ม.`; if (it.type === 'dim') len = ` · ${r2(Math.hypot(it.x2 - it.x1, it.y2 - it.y1))} ม.`;
    el.innerHTML = `<h3>${esc(title)}<small>${esc(it.id)}${len}</small></h3>${sp ? `<img class="pvw" src="${BMD.pic(it.k, 232, 150)}" alt="">` : ''}${sp || it.type === 'mep' ? hgtHtml(it) : ''}<div class="pf">` + FIELDS[it.type].filter(([f]) => !(it.type === 'mep' && (f === 'dh' && (it.rd || (LIB.systems[it.sys] || {}).shape !== 'rect') || f === 'rd' && (LIB.systems[it.sys] || {}).shape !== 'rect' || f === 'flex' && !it.rd || f === 'cab' && !['tray', 'ladder', 'mesh'].includes((LIB.systems[it.sys] || {}).way) || f === 'nohg' && !['tray', 'rect'].includes((LIB.systems[it.sys] || {}).shape) || (f === 'drop' || f === 'dropTo') && LIB.isTray(it.sys))) && !(it.type === 'eq' && (f === 'cfm' && !(it.cfm || sp && (sp.cfm || AIRT.has(it.k) || /^(ahu|fcu|inlf|exfan|rgrille|louver|erv|rtu|crac)$/.test(it.k))) || f === 'btu' && !(it.btu || sp && sp.btu))) && !(it.type === 'eq' && !(sp && sp.lm) && (f === 'lm' || f === 'off' || f === 'beam'))).map(([f, l, k]) => {
      const val = it[f] ?? (sp && sp[f] !== undefined ? sp[f] : it.type === 'room' && f === 'lux' ? (LIB.rooms[it.cls] || {}).lux : '');
      if (k === 'ksel') return `<label>${l}<select data-f="k">${Object.entries(LIB.items).filter(([q, s]) => s.cat === sp.cat).map(([q, s]) => `<option value="${q}"${q === it.k ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;
      if (k === 'wallsel') return `<label>${l}<select data-f="${f}">${opts(LIB.walls, it[f])}</select></label>`;
      if (k === 'roomsel') return `<label>${l}<select data-f="${f}">${opts(LIB.rooms, it[f])}</select></label>`;
      if (k === 'syssel') return `<label>${l}<select data-f="${f}">${sysOpts(it[f])}</select></label>`;
      if (k === 'cabsel') return `<label>${l}<select data-f="${f}">${opts(LIB.cables, it[f] || (it.sys === 'mesh' ? 'data' : 'mid'))}</select></label>`;
      if (k === 'stsel') return `<label>${l}<select data-f="${f}">${opts(ST, it.st || 'new')}</select></label>`;
      if (k === 'opsel') return `<label>${l}<select data-f="${f}"><option value="door"${it.kind === 'door' ? ' selected' : ''}>ประตู</option><option value="window"${it.kind === 'window' ? ' selected' : ''}>หน้าต่าง</option></select></label>`;
      if (k === 'swsel') { const L = BMD.SW[it.kind] || [], v = it.swing || L[0]; const op = q => `<option${q === v ? ' selected' : ''}>${esc(q)}</option>`; return `<label>${l}<select data-f="${f}">${L.includes(v) ? '' : op(v)}${BMD.SWG[it.kind].map(([n, a]) => `<optgroup label="${esc(n)}">${a.map(op).join('')}</optgroup>`).join('')}</select></label>`; }
      if (k === 'chk') return `<label class="ck"><input type="checkbox" data-f="${f}"${it[f] ? ' checked' : ''}> ${l}</label>`;
      return `<label>${l}<input data-f="${f}" ${k === 'text' ? 'type="text"' : 'type="number" step="0.05" inputmode="decimal"'} value="${esc(val)}"></label>`;
    }).join('') + `</div>${it.type === 'mep' && window.BHV && LIB.systems[it.sys].shape === 'rect' ? `<label>ผิวท่อลม (ทุกเส้นในงานนี้)<select id="dTh">${BHV.THEMES.map(([k, n]) => `<option value="${k}"${k === (S.dth || 'sys') ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}${it.type === 'mep' ? ptsHtml(it) : ''}${sp && sp.spec ? `<p class="note">${esc(sp.spec)}</p>` : ''}<div class="row"><button id="pDup">ทำซ้ำ</button>${it.type === 'eq' ? '<button data-a="-15">-15°</button><button data-a="15">15°</button>' : ''}${it.type === 'eq' || it.type === 'room' ? '<button id="pRot">หมุน 90°</button>' : ''}${it.type === 'room' ? '<button id="pR15">หมุน 15°</button>' : ''}<button id="pDel" class="dang">ลบ</button></div>${it.type === 'eq' ? `<details class="arr"><summary>ทำซ้ำเป็นแถว/ตาราง</summary><div class="pf"><label>จำนวนแนว x<input id="aN" type="number" min="1" max="50" value="3"></label><label>จำนวนแนว y<input id="aM" type="number" min="1" max="50" value="1"></label><label>ระยะ x (ม.)<input id="aX" type="number" step="0.1" value="${Math.max(1, r2(Math.ceil((it.w ?? sp.w) * 10) / 10 + (sp.lm ? 2 : .2)))}"></label><label>ระยะ y (ม.)<input id="aY" type="number" step="0.1" value="${Math.max(1, r2(Math.ceil((it.d ?? sp.d) * 10) / 10 + (sp.lm ? 2 : .2)))}"></label></div><button id="aGo">สร้าง</button></details><div class="row"><button id="pCen">จัดกลางห้อง</button></div>` : ''}${it.type === 'room' ? `<h3 class="sh">รูปทรงห้อง</h3>${shapeBtns(it.poly ? it.shape : 'rect', 'data-rs', 'free')}<p class="note">ลากจุดสีชมพูเพื่อย้ายมุม · ลากจุดขาวเพื่อเพิ่มมุม · ดับเบิลคลิกจุดเพื่อลบมุม · ผนัง ประตู หน้าต่างตามไปด้วย</p><div class="row"><button id="pWal">สร้างผนังรอบห้อง</button></div><h3 class="sh">ผิวพื้น</h3>${swatch(it.floor, 'data-fl')}${it.floor === 'col' ? `<label>สีพื้น<input id="fcol" type="color" value="${esc(it.fcol || '#b9b8b3')}"></label>` : ''}` : ''}`;
    if (it.type === 'room') { el.querySelectorAll('[data-fl]').forEach(b => b.onclick = () => { commit(); const y = el.querySelector('.fsw').scrollTop; if (b.dataset.fl === 'room') delete it.floor; else it.floor = b.dataset.fl; rebuild(); props(); const f = $('props').querySelector('.fsw'); if (f) f.scrollTop = y; }); el.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { const k = b.dataset.rs, s = G.shapes[k]; let w = it.w, d = it.d; if (s.ar) { w = Math.min(w, d / s.ar); d = w * s.ar; } commit(); reshape(it, s.f(w, d).map(p => [it.x + p[0], it.y + p[1]]), k); rebuild(); props(); }); $('pR15').onclick = () => rotRoom(it, 15); $('pWal').onclick = () => { commit(); const n = S.items.length; edgeWalls(it, { mat: wallKey, t: LIB.walls[wallKey].t, h: it.h || S.site.H }); const c = S.items.length - n; rebuild(); toast(c ? `เพิ่มผนัง ${c} ช่วง (${LIB.walls[wallKey].name})` : 'มีผนังรอบห้องครบแล้ว'); }; if ($('fcol')) $('fcol').onchange = e => { commit(); it.fcol = e.target.value; rebuild(); }; }
    el.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', () => {
      commit(); const f = inp.dataset.f; let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? parseFloat(inp.value) : inp.value;
      if (inp.type === 'number' && !isFinite(v)) v = undefined;
      const P0 = it.type === 'room' && ['x', 'y', 'w', 'd'].includes(f) ? G.pts(it) : null; if (P0 && !(v > (f === 'w' || f === 'd' ? .3 : -1e6))) { props(); return; }
      if (v === undefined || v === '' || f === 'dim' && !v) delete it[f]; else it[f] = v; if (P0) { if (f === 'w' || f === 'd') { const s = G.shapes[it.shape]; if (s && s.ar && it.shape === 'circle') it.w = it.d = v; } refit(it, P0); }
      if (it.type === 'eq' && f === 'rot') it.fr = 1;
      if (it.type === 'eq' && f === 'k') for (const q of ['w', 'd', 'h', 'load', 'lm', 'btu', 'beam', 'fu']) delete it[q];
      if (it.type === 'mep' && ['size', 'dh', 'rd', 'flex', 'sys'].includes(f)) { if (!it.rd) { delete it.rd; delete it.flex; } const m = (it.label || '').match(/^(SA|RA|OA|EA|KEA) (Ø?\d+(?:×\d+)?)( ท่ออ่อน)?$/); if (m) { const z = it.size || LIB.systems[it.sys].size; it.label = `${f === 'sys' ? it.sys.toUpperCase() : m[1]} ${it.rd ? 'Ø' + z : z + '×' + (it.dh || Math.round(Math.max(150, z * .6)))}${it.flex ? ' ท่ออ่อน' : ''}`; } }
      if (it.type === 'wall' && f === 'mat') it.t = LIB.walls[v].t;
      rebuild(); props();
    }));
    if ($('aGo')) { $('aGo').onclick = () => { const n = Math.min(50, Math.max(1, +$('aN').value || 1)), m = Math.min(50, Math.max(1, +$('aM').value || 1)), dx = +$('aX').value || 0, dy = +$('aY').value || 0; if (n * m < 2) return; if (n * m > 400) { toast('มากสุดครั้งละ 400 ชิ้น'); return; } commit(); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (i || j) { const c = { ...it, id: nid('e'), x: r2(it.x + i * dx), y: r2(it.y + j * dy) }; delete c.label; S.items.push(c); } rebuild(); props(); toast(`เพิ่ม ${n * m - 1} ชิ้น`); }; $('pCen').onclick = () => { const r = S.items.find(r => r.type === 'room' && G.in(r, it.x, it.y)); if (!r) { toast('ชิ้นนี้ไม่ได้อยู่ในห้อง'); return; } commit(); [it.x, it.y] = G.mid(r).map(r2); rebuild(); props(); }; }
    if ($('dTh')) $('dTh').onchange = e => { commit(); if (e.target.value === 'sys') delete S.dth; else S.dth = e.target.value; rebuild(); props(); };
    if (it.type === 'mep') ptsBind(it); hgtBind(it); $('pDel').onclick = delSel; $('pDup').onclick = dupSel; if ($('pRot')) $('pRot').onclick = () => rotSel(90); el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => rotSel(+b.dataset.a));
  }
  // ---------- ปรับระดับความสูงจากพื้น ----------
  const zOf = it => it.z ?? (it.type === 'eq' ? LIB.items[it.k] : LIB.systems[it.sys]).z ?? 0, hOf = it => it.type === 'eq' ? it.h ?? LIB.items[it.k].h : 0;
  const ceilAt = it => { const [x, y] = it.type === 'eq' ? [it.x, it.y] : it.pts[0], r = S.items.find(r => r.type === 'room' && G.in(r, x, y)); return Math.min((r && r.h) || S.site.H, S.site.H); };
  function hgtHtml(it) { const z = r2(zOf(it)), c = r2(Math.max(0, ceilAt(it) - hOf(it))), P = [[0, 'พื้น'], [.3, '0.30'], [1.2, '1.20'], [1.5, '1.50'], [c, 'ชิดฝ้า']]; return `<div class="hgt"><label for="hZ">${it.type === 'mep' && it.pts.some(p => p.length > 2) ? 'ระดับกึ่งกลางท่อที่จุดแรก (ม.) เลื่อนทั้งเส้น' : `ความสูงจากพื้นถึงใต้${it.type === 'eq' ? 'อุปกรณ์' : 'ท่อ/ราง'} (ม.)`}</label><div class="hr"><input id="hS" type="range" min="${Math.min(0, z)}" max="${Math.max(ceilAt(it), z)}" step="0.05" value="${z}" aria-label="เลื่อนปรับความสูง"><input id="hZ" type="number" step="0.05" inputmode="decimal" value="${z}"></div><div class="row">${P.map(([v, n]) => `<button data-hz="${v}">${n}</button>`).join('')}</div><p class="note" id="hT">${hgtTxt(it)}</p></div>`; }
  const hgtTxt = it => (it.type === 'eq' ? `ขอบบน ${r2(zOf(it) + hOf(it)).toFixed(2)} ม. · ` : '') + `ฝ้า/หลังคา ${r2(ceilAt(it)).toFixed(2)} ม. · ปุ่ม PageUp/PageDown ปรับทีละ 10 ซม.`;
  // ท่อหลายระดับ: เลื่อนทั้งเส้นขึ้นลงโดยคงรูปเดิม
  const lift = (it, v) => { if (it.type === 'mep' && it.pts.some(p => p.length > 2)) { const d = v - zOf(it); it.pts = it.pts.map(p => p.length > 2 ? [p[0], p[1], r2(p[2] + d)] : p); } it.z = r2(v); };
  function setZ(it, v, live) { if (!isFinite(v)) return; lift(it, v); rebuild(); if (live) { if (document.activeElement !== $('hZ')) $('hZ').value = it.z; $('hS').value = it.z; $('hT').textContent = hgtTxt(it); } else props(); }
  function ptsHtml(it) { const L = it.pts; return `<details class="ptl"${ptOpen ? ' open' : ''}><summary>จุดในแนวท่อ ${L.length} จุด</summary><p class="note">ลากจุดสีชมพูในโมเดลเพื่อย้าย · ลากจุดขาวเพื่อเพิ่มจุดหัก · ดับเบิลคลิกจุดเพื่อลบ</p>${L.length > 60 ? '' : `<div class="ptg"><b>x</b><b>y</b><b>ระดับ</b><i></i>${L.map((p, i) => [0, 1, 2].map(c => `<input type="number" step="0.05" data-p="${i},${c}" aria-label="จุด ${i + 1} ${['x', 'y', 'ระดับ'][c]}" value="${r2(c < 2 ? p[c] : p[2] ?? it.z ?? 0)}">`).join('') + `<button data-pd="${i}" aria-label="ลบจุด ${i + 1}"${L.length < 3 ? ' disabled' : ''}>×</button>`).join('')}</div><button id="ptAdd">+ ต่อท่อออกไปอีก 1 ม.</button>`}</details>`; }
  let ptOpen = false;
  function ptsBind(it) { const q = $('props'), d = q.querySelector('.ptl'); if (!d) return; d.ontoggle = () => { ptOpen = d.open; }; q.querySelectorAll('[data-p]').forEach(n => n.onchange = () => { const v = parseFloat(n.value), [i, c] = n.dataset.p.split(',').map(Number); if (!isFinite(v)) { props(); return; } commit(); const p = it.pts[i]; if (c === 2) { it.pts = it.pts.map(a => [a[0], a[1], a[2] ?? it.z ?? 0]); it.pts[i][2] = r2(v); it.z = it.pts[0][2]; } else p[c] = r2(v); rebuild(); props(); }); q.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { if (it.pts.length < 3) return; commit(); it.pts.splice(+b.dataset.pd, 1); rebuild(); props(); }); if ($('ptAdd')) $('ptAdd').onclick = () => { commit(); const P = it.pts, a = P[P.length - 1]; let b = null; for (let i = P.length - 2; i >= 0 && !b; i--) if (!sameP(P[i], a)) b = P[i]; const l = b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 1, u = b ? [(a[0] - b[0]) / l, (a[1] - b[1]) / l] : [1, 0]; P.push([r2(a[0] + u[0]), r2(a[1] + u[1]), ...a.slice(2)]); rebuild(); props(); }; }
  function hgtBind(it) { const s = $('hS'); if (!s) return; let on = 0; const st = () => { if (!on) { commit(); on = 1; } }; s.oninput = () => { st(); setZ(it, +s.value, 1); }; s.onchange = () => { on = 0; props(); }; $('hZ').onchange = e => { if (!isFinite(parseFloat(e.target.value))) { props(); return; } commit(); setZ(it, parseFloat(e.target.value)); }; $('props').querySelectorAll('[data-hz]').forEach(b => b.onclick = () => { commit(); setZ(it, +b.dataset.hz); }); }
  const mepLen = m => m.pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - m.pts[i - 1][0], p[1] - m.pts[i - 1][1], (p[2] ?? m.z) - (m.pts[i - 1][2] ?? m.z)) : 0, 0) + (m.drop ? Math.max(0, m.z - (m.dropTo ?? .3)) : 0) + (m.drops || []).reduce((s, d) => s + Math.abs(d[2] - d[3]), 0);

  // ---------- tool options ----------
  const sysOpts = v => [...new Set(Object.values(LIB.systems).map(s => s.grp))].map(g => `<optgroup label="${esc(g)}">${Object.entries(LIB.systems).filter(([, s]) => s.grp === g).map(([k, s]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>`).join(''); let cabKey = '';
  function toolOpts() {
    const el = $('toolOpts'); if (!el) return;
    if (tool === 'wall') el.innerHTML = `<label>วัสดุ<select id="wallSel">${opts(LIB.walls, wallKey)}</select></label><label>สูง (ม.)<input id="wallH" type="number" step="0.1" value="${S.site.H}"></label><label class="ck"><input type="checkbox" id="wallRm" checked> ปิดวงแล้วสร้างพื้นห้องให้</label><p class="note">คลิกจุดต่อจุด · กลับมาคลิกจุดแรกเพื่อปิดวง · ดับเบิลคลิกหรือ Enter จบ · ล็อกแนวตั้ง-นอนอัตโนมัติ (Alt ปลดล็อก)</p>`;
    else if (tool === 'room') el.innerHTML = `<h3 class="sh" style="margin-top:0">รูปทรง</h3>${shapeBtns(rShape, 'data-sp')}${rShape === 'free' ? '' : `<div class="pf"><label>กว้าง (ม.)<input id="rW" type="number" step="0.1" min="0.3" placeholder="ลากเอง"></label><label>ยาว (ม.)<input id="rD" type="number" step="0.1" min="0.3" placeholder="ลากเอง"${G.shapes[rShape].ar ? ' disabled' : ''}></label></div>`}<label>ประเภทห้อง<select id="roomSel">${opts(LIB.rooms, roomKey)}</select></label><label class="ck"><input type="checkbox" id="roomWalls" checked> สร้างผนังรอบห้อง</label><label>วัสดุผนัง<select id="wallSel">${opts(LIB.walls, wallKey)}</select></label><label>สูง (ม.)<input id="wallH" type="number" step="0.1" value="${S.site.H}"></label><p class="note">${rShape === 'free' ? 'คลิกทีละมุมตามต้องการ กลับมาคลิกจุดแรกหรือกด Enter เพื่อปิดห้อง · กด Alt ค้างเพื่อวาดเฉียงอิสระ · Esc เริ่มใหม่' : 'คลิกมุมที่ 1 แล้วมุมตรงข้าม หรือใส่กว้าง/ยาวแล้วคลิกวางครั้งเดียว'}</p><h3 class="sh">ผิวพื้น</h3>${swatch(rFloor, 'data-rf')}`, el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { rShape = b.dataset.sp; draft = []; toolOpts(); drawDraft(); }), el.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => { rFloor = b.dataset.rf; el.querySelectorAll('[data-rf]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    else if (tool === 'door' || tool === 'window') { const w = tool === 'window'; el.innerHTML = `<label>กว้าง (ม.)<input id="opW" type="number" step="0.05" value="${w ? 1.2 : 0.9}"></label><label>สูง (ม.)<input id="opH" type="number" step="0.05" value="${w ? 1.2 : 2.1}"></label>${w ? '<label>ขอบล่าง (ม.)<input id="opS" type="number" step="0.05" value="0.9"></label>' : '<label class="ck"><input type="checkbox" id="opF"> ประตูทนไฟ</label>'}${BMD.SWG[tool].map(([t, a]) => `<h3 class="sh">${w ? 'หน้าต่าง' : 'ประตู'} · ${esc(t)}</h3><div class="lg">${a.map(n => `<button data-sw="${esc(n)}" aria-pressed="${n === swKey[tool]}"><img alt="" width="112" height="84"><span>${esc(n)}</span></button>`).join('')}</div>`).join('')}<p class="note">คลิกบนผนังเพื่อวาง</p>`; const D = { 'สวิงคู่': [1.8, 2.1], 'บานเลื่อน': [1.2, 2.1], 'บานเลื่อนคู่': [2.4, 2.4], 'บานม้วน': [3, 3.5], 'กระจกเลื่อนอัตโนมัติ': [2, 2.2], 'ประตูห้องเย็น': [1.2, 2.2], 'ม่านริ้ว PVC': [2, 2.4] }, setSz = () => { const q = BMD.swSize(tool, swKey[tool]); $('opW').value = q[0]; $('opH').value = q[1]; }, job = ++thJob; setSz(); el.querySelectorAll('[data-sw]').forEach((b, i) => { b.onclick = () => { swKey[tool] = b.dataset.sw; el.querySelectorAll('[data-sw]').forEach(x => x.setAttribute('aria-pressed', x === b)); setSz(); }; setTimeout(() => { if (job === thJob && b.isConnected) b.querySelector('img').src = BMD.pic(`#|${tool}|${b.dataset.sw}|0`, 112, 84); }, 10 * i); }); }
    else if (tool === 'mep') { const sy = LIB.systems[sysKey]; el.innerHTML = `<label>ระบบ<select id="sysSel">${sysOpts(sysKey)}</select></label>${sy.use ? `<p class="note"><b>เหมาะกับ:</b> ${esc(sy.use)}</p>` : ''}<label>${LIB.isTray(sysKey) ? 'ความกว้าง' : 'ขนาด'} (มม.)<input id="mepSize" type="number" list="mepL" value="${sy.size}"></label>${sy.sizes ? `<datalist id="mepL">${sy.sizes.map(v => `<option value="${v}">`).join('')}</datalist><div class="row szs">${sy.sizes.map(v => `<button data-sz="${v}">${v}</button>`).join('')}</div>` : ''}${['tray', 'ladder', 'mesh'].includes(sy.way) ? `<label>สายในราง<select id="mepCab">${opts(LIB.cables, cabKey || (sysKey === 'mesh' ? 'data' : 'mid'))}</select></label>` : ''}<label>ระดับ (ม.)<input id="mepZ" type="number" step="0.1" value="${sy.z}"></label><p class="note">คลิกจุดเลี้ยว · ดับเบิลคลิกหรือ Enter จบ · เดินขนานกริดอัตโนมัติ</p>`; }
    else if (tool === 'box') el.innerHTML = '<p class="note"><b>ลากซ้ายไปขวา</b> เลือกเฉพาะชิ้นที่อยู่ในกรอบทั้งชิ้น<br><b>ลากขวาไปซ้าย</b> เลือกทุกชิ้นที่โดนกรอบ</p><p class="note">เลือกแล้วลากย้าย หมุน ทำซ้ำ หรือลบพร้อมกันได้ · Ctrl+A เลือกทั้งหมด</p>';
    else if (tool === 'eq') el.innerHTML = libHtml();
    else if (tool === 'meas') el.innerHTML = '<p class="note">คลิก 2 จุดบนพื้น ระยะจะขึ้นที่มุมซ้ายล่าง · กด Shift ค้างเพื่อไม่ให้จุดเกาะกริด · Esc เลิก</p><label class="ck"><input type="checkbox" id="msK" checked> ปักเส้นบอกระยะไว้ในแบบ</label><p class="note">ปุ่ม "มาร์คระยะ" ด้านบนใช้แสดงระยะหน้าต่าง ประตู และรางไฟทั้งหมดพร้อมกัน</p>';
    else if (tool === 'note') el.innerHTML = '<label>ข้อความ<input id="ntT" type="text" maxlength="80" placeholder="เช่น เจาะผนังตรงนี้"></label><p class="note">พิมพ์แล้วคลิกตำแหน่งในแบบ โน้ตจะแสดงในแปลน PDF ด้วย</p>';
    else if (tool === 'ink') { const cs = [['#dc2626', 'แดง'], ['#1d4ed8', 'น้ำเงิน'], ['#15803d', 'เขียว'], ['#111111', 'ดำ']]; el.innerHTML = `<div class="row">${cs.map(([c, n]) => `<button data-ic="${c}" aria-pressed="${!inkE && inkC === c}"><span class="isw" style="background:${c}"></span>${n}</button>`).join('')}</div><label>ขนาดเส้น<select id="ikW">${[[2, 'บาง'], [3, 'กลาง'], [6, 'หนา'], [14, 'เน้นข้อความ']].map(([v, n]) => `<option value="${v}"${v === inkW ? ' selected' : ''}>${n}</option>`).join('')}</select></label><div class="row"><button id="ikE" aria-pressed="${inkE}">ยางลบ</button><button id="ikT">มุมแปลน</button></div><p class="note">เขียนลงบนพื้นของแบบ เส้นถูกบันทึกไปกับงาน เขียนง่ายที่สุดในมุมแปลน · ปากกาเขียน นิ้วเลื่อนและซูม · ผิดแล้วกด "ย้อน"</p>`; el.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { inkC = b.dataset.ic; inkE = false; toolOpts(); }); $('ikE').onclick = () => { inkE = !inkE; toolOpts(); }; $('ikT').onclick = () => fit('top'); $('ikW').onchange = e => { inkW = +e.target.value; }; }
    else if (tool === 'cal') el.innerHTML = '<p class="note">คลิกจุดที่ 1 แล้วจุดที่ 2 บนระยะที่รู้ค่าจริง · Esc ยกเลิก</p>';
    else el.innerHTML = '<p class="note">ลากเพื่อหมุนมุมมอง · ล้อเมาส์/สองนิ้วซูม · คลิกขวาลากเพื่อเลื่อน</p>';
    const ws = $('wallSel'); if (ws) ws.onchange = () => { wallKey = ws.value; };
    const rs = $('roomSel'); if (rs) rs.onchange = () => { roomKey = rs.value; };
    const ss = $('sysSel'); if (ss) ss.onchange = () => { sysKey = ss.value; const sy = LIB.systems[sysKey]; toolOpts(); }; el.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { $('mepSize').value = b.dataset.sz; }); if ($('mepCab')) $('mepCab').onchange = e => { cabKey = e.target.value; };
    if (tool === 'eq') { eqInfo(); const q = $('libQ'); q.oninput = () => libList(q.value); const B = [...el.querySelectorAll('[data-gp]')]; B.forEach(b => b.onclick = () => { libG = b.dataset.gp; q.value = ''; B.forEach(x => x.setAttribute('aria-selected', x === b)); libList(); }); libList(); el.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => setTool(b.dataset.go); setTimeout(() => { if (b.isConnected) b.querySelector('img').src = BMD.pic(`#|${b.dataset.go}|${b.dataset.go === 'door' ? 'สวิง' : 'บานเลื่อน'}|0`, 56, 42); }, 120); }); B.forEach((b, i) => setTimeout(() => { if (b.isConnected) b.querySelector('img').src = BMD.pic(LIB.groups[i].icon, 56, 42); }, 5 * i)); }
  }
  function eqInfo() { const el = $('eqI'), v = LIB.items[eqKey]; if (!el || !v) return; el.innerHTML = `<div class="eqh"><img src="${BMD.pic(eqKey, 232, 150)}" alt=""><div><b>${esc(v.name)}</b><p class="note">กว้าง ${r2(v.w)} × ลึก ${r2(v.d)} × สูง ${r2(v.h)} ม.</p></div></div>${v.spec ? `<details><summary class="note">สเปก</summary><p class="note">${esc(v.spec)}</p></details>` : ''}<label>วางที่ความสูงจากพื้น (ม.)<input id="eqZ" type="number" step="0.05" inputmode="decimal" value="${newZ()}"></label>`; $('eqZ').oninput = e => { const n = parseFloat(e.target.value); eqZ = isFinite(n) ? n : null; drawDraft(); }; }
  let thJob = 0; function thumbs(el) { const L = [...el.querySelectorAll('.lg button')], job = ++thJob; (function next() { if (job !== thJob || !el.isConnected) return; const t0 = performance.now(); while (L.length && performance.now() - t0 < 12) { const b = L.shift(); b.querySelector('img').src = BMD.pic(b.dataset.k || `#|${b.dataset.dw}|0`, 112, 84); } if (L.length) requestAnimationFrame(next); })(); }
  const eqBtn = k => `<button data-k="${k}" aria-pressed="${k === eqKey}"><img alt="" width="112" height="84"><span>${esc(LIB.items[k].name)}</span></button>`;
  function libHtml() {
    return `<div id="eqI"></div><input id="libQ" type="search" placeholder="ค้นหาจาก ${Object.keys(LIB.items).length} รายการ" aria-label="ค้นหาอุปกรณ์"><div class="gp" role="tablist" aria-label="หมวดอุปกรณ์">${LIB.groups.map(g => `<button data-gp="${g.id}" role="tab" aria-selected="${g.id === libG}"><img alt="" width="56" height="42"><span>${esc(g.name)}</span></button>`).join('')}<button data-go="door"><img alt="" width="56" height="42"><span>ประตู</span></button><button data-go="window"><img alt="" width="56" height="42"><span>หน้าต่าง</span></button></div><div class="lib" id="libL"></div><p class="note">เลือกแล้วคลิกวางในแบบ · R หมุนก่อนวาง</p>`;
  }
  function libList(q = '') { const L = $('libL'); if (!L) return; const t = q.trim().toLowerCase(), all = LIB.groups.flatMap(g => g.subs.flatMap(s => s[1].map(k => [k, g, s[0]]))); let h;
    if (t) { const f = all.filter(([k, g, s]) => (LIB.items[k].name + ' ' + g.name + ' ' + s + ' ' + k).toLowerCase().includes(t)); const dw = ['door', 'window'].flatMap(k => BMD.SW[k].filter(n => ((k === 'door' ? 'ประตู ' : 'หน้าต่าง ') + n).toLowerCase().includes(t)).map(n => [k, n])); h = f.length || dw.length ? `<h4>พบ ${f.length + dw.length} รายการ</h4><div class="lg">${dw.map(([k, n]) => `<button data-dw="${k}|${esc(n)}"><img alt="" width="112" height="84"><span>${k === 'door' ? 'ประตู' : 'หน้าต่าง'} ${esc(n)}</span></button>`).join('')}${f.map(x => eqBtn(x[0])).join('')}</div>` : '<p class="note">ไม่พบอุปกรณ์นี้ ลองคำอื่น หรือดูตามหมวด</p>'; }
    else { const g = LIB.groups.find(g => g.id === libG) || LIB.groups[0]; h = (recent.length ? `<h4>ใช้ล่าสุด</h4><div class="lg">${recent.slice(0, 4).map(eqBtn).join('')}</div>` : '') + g.subs.map(([n, ks]) => `<h4>${esc(g.name)} · ${esc(n)}</h4><div class="lg">${ks.map(eqBtn).join('')}</div>`).join(''); }
    L.innerHTML = h; L.querySelectorAll('[data-dw]').forEach(b => b.onclick = () => { const [k, n] = b.dataset.dw.split('|'); swKey[k] = n; setTool(k); }); L.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { eqKey = b.dataset.k; eqZ = null; L.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === eqKey)); eqInfo(); drawDraft(); }); thumbs(L); }
  function used(k) { recent = [k, ...recent.filter(x => x !== k)].slice(0, 6); try { localStorage.setItem('build-recent', JSON.stringify(recent)); } catch (e) {} }

  // ---------- views ----------
  function fit(kind) {
    const { L, W } = S.site, tz = viewAll ? FL.top() : 0; const c = P3(L / 2, W / 2, viewAll ? tz / 2 - FL.base(FL.cur()) : 0), span = Math.max(L, W, tz * 1.6);
    if (kind === 'top') { cam = ortho; const a = host.clientWidth / host.clientHeight, h = span * .65; ortho.left = -h * a; ortho.right = h * a; ortho.top = h; ortho.bottom = -h; ortho.updateProjectionMatrix(); cam.position.set(c.x, 200, c.z + .001); }
    else { cam = persp; if (kind === 'eye') cam.position.set(c.x - L * .45, 1.6, c.z + W * .4); else cam.position.set(c.x + span * .75, span * .6, c.z + span * .85); }
    const t = ctl.target.clone(); ctl.dispose(); ctl = new THREE.OrbitControls(cam, cv); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * .495;
    if (kind === 'top') { ctl.enableRotate = false; ctl.touches.ONE = THREE.TOUCH.PAN; ctl.touches.TWO = THREE.TOUCH.DOLLY_PAN; } ctl.target.copy(kind === 'eye' ? P3(L / 2, W / 2, 1.4) : c); ctl.update(); size();
  }
  function size() { RL.dirty(); const w = host.clientWidth, h = host.clientHeight; R.setSize(w, h, false); persp.aspect = w / h; persp.updateProjectionMatrix();
    if (cam === ortho) { const hh = (ortho.top - ortho.bottom) / 2; ortho.left = -hh * w / h; ortho.right = hh * w / h; ortho.updateProjectionMatrix(); } }
  new ResizeObserver(size).observe(host);

  // ---------- labels overlay ----------
  const lbHost = $('lbs'); const v3 = new THREE.Vector3(); const pool = [];
  function drawLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    const box = [], pr = { sel: 0, dm: 1, rm: 2, pn: 3, nt: 4, eq: 5 }; labels.sort((a, b) => (pr[a[2]] ?? 6) - (pr[b[2]] ?? 6)); // ป้ายสำคัญก่อน ซ้อนกันแล้วซ่อนตัวรอง
    for (let i = 0; i < Math.max(pool.length, labels.length); i++) {
      if (!pool[i]) { const d = document.createElement('div'); lbHost.appendChild(d); pool[i] = d; }
      const d = pool[i], L = labels[i]; if (!L) { d.style.display = 'none'; continue; }
      v3.copy(L[1]).project(cam); let vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05; const X = (v3.x + 1) / 2 * w, Y = (1 - v3.y) / 2 * h, bw = L[0].length * 3.4 + 8;
      if (vis) { if (box.some(q => Math.abs(q[0] - X) < q[2] + bw && Math.abs(q[1] - Y) < 20)) vis = false; else box.push([X, Y, bw]); }
      d.style.display = vis ? '' : 'none'; if (!vis) continue;
      if (d.textContent !== L[0]) d.textContent = L[0]; d.className = 'lb ' + L[2];
      d.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`;
    }
  }
  (function loop() { requestAnimationFrame(loop); fx.tick && fx.tick(cam, ctl); ctl.update(); if (RL.on) RL.frame(cam); else R.render(scene, cam); drawLabels(); })();

  // ---------- analysis: BOQ + simple simulation ----------
  function inRoom(r, x, y) { return G.in(r, x, y); }
  function analyse() {
    const eqs = S.items.filter(i => i.type === 'eq'), rooms = S.items.filter(i => i.type === 'room');
    const cnt = {}; eqs.forEach(e => { const k = e.k; cnt[k] = (cnt[k] || 0) + (e.qty || 1); });
    const walls = {}; S.items.filter(i => i.type === 'wall').forEach(w => { const len = wallLen(w), op = wallOpenings(w).reduce((s, o) => s + o.w * o.h, 0); const k = w.mat; walls[k] = walls[k] || { len: 0, area: 0 }; walls[k].len += len; walls[k].area += Math.max(0, len * w.h - op); });
    const opens = {}; S.items.filter(i => i.type === 'open').forEach(o => { const k = `${o.kind === 'window' ? 'หน้าต่าง' : o.fire ? 'ประตูทนไฟ' : 'ประตู'} ${r2(o.w)}×${r2(o.h)} ม.`; opens[k] = (opens[k] || 0) + 1; });
    const mep = {}; S.items.filter(i => i.type === 'mep').forEach(m => { const k = `${m.sys}|${m.size || LIB.systems[m.sys].size}`; mep[k] = (mep[k] || 0) + mepLen(m); });
    let kw = 0, btu = 0, fu = 0, cfm = 0; eqs.forEach(e => { const s = LIB.items[e.k] || {}, q = e.qty || 1; kw += (e.load ?? s.load ?? 0) * q; btu += (e.btu ?? s.btu ?? 0) * q; fu += (e.fu ?? s.fu ?? 0) * q; cfm += (e.cfm ?? s.cfm ?? 0) * q; });
    const rr = rooms.map(r => { const rs = LIB.rooms[r.cls] || LIB.rooms.gen, a = G.area(r), hh = r.h || S.site.H, need = a * rs.btu * (rs.btu && hh > 2.5 ? 1 + Math.min(.1, .05 + (hh - 2.5) * .1) : 1); const have = eqs.filter(e => inRoom(r, e.x, e.y)).reduce((s, e) => s + (e.btu ?? LIB.items[e.k].btu ?? 0) * (e.qty || 1), 0);
      const vol = a * (r.h || S.site.H), cfmNeed = rs.ach ? vol * rs.ach / 60 * 35.315 : 0, cfmHave = eqs.filter(e => inRoom(r, e.x, e.y)).reduce((s, e) => s + (e.cfm ?? LIB.items[e.k].cfm ?? 0) * (e.qty || 1), 0);
      return { r, rs, a, need, have, cfmNeed, cfmHave }; });
    return { cnt, walls, opens, mep, kw, btu, fu, cfm, rr };
  }
  const fmt = (x, d = 0) => isFinite(x) ? Number(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–';
  function boqRows() {
    const A = analyse(), rows = [];
    Object.entries(A.walls).forEach(([k, v]) => rows.push(['ผนัง', LIB.walls[k].name, fmt(v.area, 1), 'ตร.ม.', `ยาวรวม ${fmt(v.len, 1)} ม.`]));
    Object.entries(A.opens).forEach(([k, v]) => rows.push(['ประตู/หน้าต่าง', k, v, 'ชุด', '']));
    Object.entries(A.cnt).forEach(([k, v]) => { const s = LIB.items[k]; rows.push([(LIB.cats.find(c => c[0] === s.cat) || [, ''])[1], s.name, v, 'ชุด', [s.load ? s.load + ' kW' : '', s.btu ? fmt(s.btu) + ' BTU' : ''].filter(Boolean).join(' · ')]); });
    Object.entries(A.mep).forEach(([k, v]) => { const [sy, sz] = k.split('|'); const s = LIB.systems[sy]; rows.push([s.grp, `${s.name} ${sz} มม.`, fmt(v * 1.1, 1), 'ม.', 'รวมเผื่อ 10%']); });
    S.items.filter(i => i.type === 'room').forEach(r => rows.push(['ห้อง', r.name || (LIB.rooms[r.cls] || {}).name, fmt(G.area(r), 1), 'ตร.ม.', `${r2(r.w)}×${r2(r.d)} ม.`]));
    return { rows, A };
  }

  // ---------- templates ----------
  const T = {};
  T.blank = () => blank();
  T.house = () => { const s = { v: 1, name: 'บ้านชั้นเดียว 2 ห้องนอน', kind: 'house', site: { L: 12, W: 9, H: 2.8, grid: .1 }, items: [] }; S = s;
    const R = (cls, name, x, y, w, d) => s.items.push({ id: nid('r'), type: 'room', cls, name, x, y, w, d, h: 2.6 });
    R('living', 'ห้องนั่งเล่น', 0, 0, 6, 5); R('kitchen', 'ครัว', 6, 0, 3, 5); R('bed', 'ห้องนอน 1', 0, 5, 4, 4); R('bed', 'ห้องนอน 2', 4, 5, 4, 4); R('toilet', 'ห้องน้ำ', 8, 5, 2, 2.5); R('mech', 'ห้องเก็บของ', 8, 7.5, 2, 1.5); R('gen', 'ซักล้าง', 9, 0, 3, 5); R('gen', 'ระเบียงหลัง', 10, 5, 2, 4);
    const Wl = (x1, y1, x2, y2, m = 'brick') => { const w = { id: nid('w'), type: 'wall', mat: m, t: LIB.walls[m].t, h: 2.8, x1, y1, x2, y2 }; s.items.push(w); return w; };
    const O = (w, kind, pos, wd, h, sill = 0, swing = 'สวิง') => s.items.push({ id: nid('o'), type: 'open', kind, wall: w.id, pos, w: wd, h, sill, fire: false, swing });
    const f = Wl(0, 0, 12, 0), rt = Wl(12, 0, 12, 9), bk = Wl(12, 9, 0, 9), lf = Wl(0, 9, 0, 0), mid = Wl(0, 5, 10, 5, 'gypsum'); Wl(4, 5, 4, 9, 'gypsum'); Wl(8, 5, 8, 9, 'gypsum'); const kt = Wl(6, 0, 6, 5, 'gypsum'), ld = Wl(9, 0, 9, 5, 'gypsum'); Wl(8, 7.5, 10, 7.5, 'gypsum'); const st = Wl(10, 5, 10, 9, 'gypsum');
    O(f, 'door', 1.2, 1, 2.1); O(f, 'window', 4, 2, 1.2, .9); O(f, 'window', 7.5, 1.2, 1, 1.1); O(rt, 'door', 2.5, .9, 2.1); O(bk, 'window', 6, 1.6, 1.2, .9); O(bk, 'window', 10, 1.6, 1.2, .9); O(lf, 'window', 6.5, 1.8, 1.2, .9); O(mid, 'door', 3.4, .8, 2.1); O(mid, 'door', 4.7, .8, 2.1); O(mid, 'door', 8.45, .7, 2.1); O(kt, 'door', 2.5, 1.6, 2.1, 0, 'บานเลื่อน'); O(ld, 'door', 1.6, .8, 2.1); O(st, 'door', 3.3, .7, 2.1); O(st, 'window', 1.2, .5, .4, 1.9);
    const E = (k, x, y, rot = 0, z) => s.items.push({ id: nid('e'), type: 'eq', k, x, y, rot, z: z ?? LIB.items[k].z });
    E('wc', 9.6, 7.05, 0); E('basin', 8.35, 6.7, 90); E('shower', 9.45, 5.5); E('heater', 9.88, 5.4, 90); E('exfan', 9, 6.9); E('fd', 9, 5.6); E('sink', 7.2, .4); E('fridge', 6.5, 4.5); E('stove', 8.4, .4);
    E('bed', 1.6, 7.9); E('bed', 6.6, 7.9); E('sofa', 3.6, .9); E('tv', 1.6, 4.9); E('washer', 11.5, .5); E('ac12', .2, 8, 90); E('ac12', 7.75, 7.6, 90); E('ac24', .2, 2.6, 90);
    [[1.7, 2.5], [4.3, 2.5], [7.5, 1.6], [7.5, 3.6], [2, 7], [6, 7]].forEach(([x, y]) => E('panel', x, y, 0, 2.55)); E('dl', 9, 6.3); E('dl', 9, 8.2); E('dl', 10.5, 2.5); E('dl', 11, 7);
    [[5.9, 1.2], [.1, 4.2], [6.1, 3.4], [3.9, 6], [.1, 6], [4.1, 6.2], [7.9, 6]].forEach(([x, y]) => E('outlet', x, y, 90)); E('outlet', 7.9, .1, 0, 1.15); E('outlet', 10.8, .1, 0, 1.15);
    return s; };
  T.factory = () => { const s = { v: 1, name: 'โรงงาน 40 × 24 ม.', kind: 'factory', site: { L: 40, W: 24, H: 9, grid: .5 }, items: [] }; S = s;
    const Wl = (x1, y1, x2, y2, m = 'metal', h = 9) => s.items.push({ id: nid('w'), type: 'wall', mat: m, t: LIB.walls[m].t, h, x1, y1, x2, y2 });
    Wl(0, 0, 40, 0); Wl(40, 0, 40, 24); Wl(40, 24, 0, 24); Wl(0, 24, 0, 0); Wl(28, 0, 28, 24, 'iso100'); Wl(28, 12, 40, 12, 'iso100'); Wl(0, 18, 12, 18, 'brick', 3.5); Wl(12, 18, 12, 24, 'brick', 3.5);
    const R = (cls, name, x, y, w, d, h = 9) => s.items.push({ id: nid('r'), type: 'room', cls, name, x, y, w, d, h });
    R('prod', 'ไลน์ผลิต', 0, 0, 28, 18); R('office', 'สำนักงาน', 0, 18, 12, 6, 3); R('store', 'คลังวัตถุดิบ', 28, 12, 12, 12); R('store', 'คลังสินค้า', 28, 0, 12, 12); R('gen', 'พื้นที่ส่วนกลาง', 12, 18, 16, 6);
    const E = (k, x, y, rot = 0, z) => s.items.push({ id: nid('e'), type: 'eq', k, x, y, rot, z: z ?? LIB.items[k].z });
    [4, 10, 16, 22].forEach(x => { E('machine', x, 5); E('machine', x, 12); }); E('conveyor', 14, 8.5); E('conveyor', 17, 8.5); E('mdb', 1, 16, 90); E('comp', 25, 16); E('dryer', 23, 16.5);
    for (let x = 30; x <= 38; x += 2.7) [3, 7, 15, 19].forEach(y => E('rack', x, y)); E('dock', 34, -1.5);
    for (let x = 4; x < 28; x += 6) for (let y = 3; y < 18; y += 6) E('hibay', x, y, 0, 8);
    E('fhc', .2, 9, 90); E('fext', 27.6, 2); E('exit', 20, 0.05, 0, 2.6);
    s.items.push({ id: nid('m'), type: 'mep', sys: 'tray', size: 300, z: 6, pts: [[1, 16], [1, 9], [26, 9]] });
    s.items.push({ id: nid('m'), type: 'mep', sys: 'air', size: 32, z: 4.5, pts: [[25, 15], [25, 2], [3, 2]] });
    return s; };
  T.clean = () => { const s = { v: 1, name: 'คลีนรูม ISO 7 + Gowning', kind: 'cleanroom', site: { L: 16, W: 10, H: 3.5, grid: .1 }, items: [] }; S = s;
    const Wl = (x1, y1, x2, y2, m = 'iso50', h = 3) => s.items.push({ id: nid('w'), type: 'wall', mat: m, t: LIB.walls[m].t, h, x1, y1, x2, y2 });
    Wl(0, 0, 16, 0); Wl(16, 0, 16, 10); Wl(16, 10, 0, 10); Wl(0, 10, 0, 0); Wl(4, 0, 4, 10); Wl(0, 5, 4, 5);
    const R = (cls, name, x, y, w, d) => s.items.push({ id: nid('r'), type: 'room', cls, name, x, y, w, d, h: 2.7 });
    R('clean7', 'Production ISO 7', 4, 0, 12, 10); R('clean8', 'Gowning ISO 8', 0, 5, 4, 5); R('gen', 'Changing', 0, 0, 4, 5);
    const E = (k, x, y, rot = 0, z) => s.items.push({ id: nid('e'), type: 'eq', k, x, y, rot, z: z ?? LIB.items[k].z });
    for (let x = 5.5; x < 16; x += 2.2) for (let y = 1.5; y < 10; y += 2.4) E('ffu', x, y, 0, 2.7);
    E('ffu', 2, 7.5, 0, 2.7); E('passbox', 4, 2.5, 90); E('shower2', 2, 5.6); E('lfh', 14.8, 8.5); E('bench', 9, 5); E('locker', 1, 1); [5, 10, 15].forEach(x => E('rgrille', x, 0.1, 0, .15));
    s.items.push({ id: nid('m'), type: 'mep', sys: 'ra', size: 400, z: 3.2, pts: [[5, .5], [15, .5]] });
    return s; };
  T.dgwh = () => { const s = { v: 1, name: 'คลังสินค้า DG (ตัวอย่าง)', kind: 'warehouse', site: { L: 40, W: 18, H: 9, grid: .5 }, items: [] }; S = s;
    const Wl = (x1, y1, x2, y2, m = 'metal') => s.items.push({ id: nid('w'), type: 'wall', mat: m, t: LIB.walls[m].t, h: 9, x1, y1, x2, y2 });
    Wl(0, 0, 40, 0); Wl(40, 0, 40, 18); Wl(40, 18, 0, 18); Wl(0, 18, 0, 0); Wl(30, 0, 30, 18, 'iso100'); Wl(30, 9, 40, 9, 'iso100');
    const ws = s.items.filter(i => i.type === 'wall'), O = (w, pos, wd, h, fire) => s.items.push({ id: nid('o'), type: 'open', kind: 'door', wall: w.id, pos, w: wd, h, sill: 0, fire: !!fire, swing: wd < 1.5 ? 'สวิง' : 'บานเลื่อน' });
    O(ws[4], 4.5, 3, 4); O(ws[4], 13.5, 3, 4, 1); O(ws[1], 13.5, 1, 2.1); O(ws[3], 9, 4, 4); O(ws[2], 25, 1, 2.1);
    const R = (cls, name, x, y, w, d) => s.items.push({ id: nid('r'), type: 'room', cls, name, x, y, w, d, h: 9 });
    R('store', 'คลังทั่วไป', 0, 0, 30, 18); R('dg', 'ห้องสารอันตราย (DG)', 30, 9, 10, 9); R('store', 'พื้นที่รับสินค้า', 30, 0, 10, 9);
    const E = (k, x, y, rot = 0, z) => s.items.push({ id: nid('e'), type: 'eq', k, x, y, rot, z: z ?? LIB.items[k].z });
    [1.2, 5.6, 6.8, 11.2, 12.4].forEach(y => { for (let x = 5; x <= 24; x += 2.7) E('rack', x, y); }); [10.2, 16.8].forEach(y => { for (let x = 33; x <= 37; x += 2.7) E('rack', x, y); });
    E('exac', 39.7, 11.8, 270); E('exlight', 35, 13.5, 0, 7); E('fext', 29.6, 11);
    return s; };

  // ---------- reference (PDF / DWG / SKP underlay) ----------
  let calCb = null, REF = null;
  const refGroup = new THREE.Group(); scene.add(refGroup);
  // REF.data: {tex, w, h} | {segs(Float32Array m, y up), sl, layers} | {prims:[{pos, idx, color, alpha}]}
  function drawRef() {
    RL.dirty();
    while (refGroup.children.length) { const o = refGroup.children.pop(); if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }
    const m = S.ref; if (!m || !REF || m.vis === false) return;
    const k = m.scale || 1, op = m.op ?? .7;
    if (REF.img) {
      const w = REF.w * k, h = REF.h * k, t = new THREE.TextureLoader().load(REF.img, RL.dirty); t.anisotropy = 8;
      const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false })); me.rotation.x = -Math.PI / 2; me.position.set(w / 2, .025, -h / 2); refGroup.add(me);
    }
    if (REF.segs && !REF.img) {
      const by = new Map(), off = new Set(m.off || []);
      for (let i = 0; i < REF.sl.length; i++) { const l = REF.sl[i]; if (off.has(l)) continue; let a = by.get(l); if (!a) by.set(l, a = []); const s = REF.segs, j = i * 4; a.push(s[j] * k, .03, -s[j + 1] * k, s[j + 2] * k, .03, -s[j + 3] * k); }
      for (const [l, a] of by) { const c = (REF.layers[l] || {}).c || [60, 60, 60], lum = c[0] * .3 + c[1] * .59 + c[2] * .11, d = lum > 150 ? .55 : 1; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); refGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(c[0] / 255 * d, c[1] / 255 * d, c[2] / 255 * d), transparent: true, opacity: op }))); }
    }
    if (REF.prims) for (const p of REF.prims) { if (p.l !== undefined && (m.off || []).includes(p.l)) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeVertexNormals(); const a = op * p.alpha;
      const me = new THREE.Mesh(g, RL.on ? RL.refMat(new THREE.Color(...p.color), a, m.name && /\.skp$/i.test(m.name) ? THREE.FrontSide : THREE.DoubleSide) : new THREE.MeshLambertMaterial({ color: new THREE.Color(...p.color), side: m.name && /\.skp$/i.test(m.name) ? THREE.FrontSide : THREE.DoubleSide, transparent: a < 1, opacity: a, depthWrite: a > .95 })); me.receiveShadow = true; me.castShadow = a > .6; me.scale.setScalar(k); refGroup.add(me); }
    refGroup.position.set(m.x || 0, m.z || 0, -(m.y || 0)); if (RL.on) R.shadowMap.needsUpdate = true;
  }

  // ---------- solids for export: world faces per item, metres, z up ----------
  function solids() { if (!S.fl) return solids1(); const ids = []; return FL.each(i => { const z = FL.base(i), o = solids1(), n = FL.n(), g = shell(i, S.fl.roof !== 0 && i === n - 1); g.updateMatrixWorld(true); const parts = []; g.traverse(m => { if (!m.isMesh) return; const P = m.geometry.attributes.position, I = m.geometry.index, F = [], N = I ? I.count : P.count, v = k => { const q = new THREE.Vector3().fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(m.matrixWorld); return [q.x, -q.z, q.y]; }; for (let k = 0; k < N; k += 3) F.push([v(k), v(k + 1), v(k + 2)]); parts.push({ faces: F, color: m.material.color.getHex(), alpha: 1 }); m.geometry.dispose(); }); if (parts.length) o.push({ it: { id: 'shell' + i, type: 'wall', mat: 'conc', label: 'พื้นและขอบอาคาร' }, parts }); o.forEach(q => q.parts.forEach(p => { p.faces = p.faces.map(f => f.map(v => [v[0], v[1], v[2] + z])); })); return o; }).flat(); }
  let lite = false; // ส่งออก 3 มิติใช้ท่อแบบเบา ไฟล์ไม่ใหญ่เกิน
  function solids1() { lite = true; try { return solids0(); } finally { lite = false; } }
  function solids0() {
    const keepCut = cutWalls, n = labels.length; cutWalls = false; const out = [];
    for (const it of S.items) {
      if (it.type === 'open' || it.type === 'note' || it.type === 'dim' || it.type === 'ink') continue; const g = buildItem(it); if (!g) continue; g.updateMatrixWorld(true); const parts = [];
      const fcs = (n, st) => { const M = n.matrixWorld, by = new Map(), ex = st === 'exist'; for (const f of n.userData.faces) { const id = f.c + '_' + f.a + '_' + (f.s ? 1 : 0); let p = by.get(id); if (!p) by.set(id, p = { faces: [], color: ex ? new THREE.Color(f.c).lerp(GREY, .22).getHex() : f.c, alpha: f.a, curved: f.s }); p.faces.push(f.p.map(q => { const v = new THREE.Vector3(q[0], q[2], -q[1]).applyMatrix4(M); return [v.x, -v.z, v.y]; })); } parts.push(...by.values()); };
      if (it.type === 'eq') { const n = g.children.find(o => o.userData.faces); if (!n) continue; fcs(n, it.st); out.push({ it, parts }); g.traverse(o => o.geometry && !o.geometry.userData.keep && o.geometry.dispose()); continue; }
      g.children.forEach(o => o.userData.faces && fcs(o, o.userData.st)); g.traverse(o => { if (!o.isMesh || o.geometry.userData.keep) return; const ge = o.geometry, P = ge.attributes.position, I = ge.index, F = [], v = i => { const q = new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); return [q.x, -q.z, q.y]; };
        if (ge.type === 'BoxGeometry') for (let f = 0; f < 6; f++) F.push([v(f * 4), v(f * 4 + 2), v(f * 4 + 3), v(f * 4 + 1)]);
        else if (ge.type === 'CylinderGeometry') { const s = ge.parameters.radialSegments, top = [], bot = []; for (let i = 0; i < s; i++) { const a = v(i), b = v(i + 1), c = v(s + 1 + i), d = v(s + 2 + i); F.push([a, c, d, b]); top.push(a); bot.unshift(c); } F.push(top, bot); }
        else if (ge.type !== 'SphereGeometry') { const n = I ? I.count : P.count, x = i => I ? I.getX(i) : i; for (let i = 0; i < n; i += 3) F.push([v(x(i)), v(x(i + 1)), v(x(i + 2))]); }
        if (F.length) parts.push({ faces: F, color: o.userData.xc ?? o.material.color.getHex(), alpha: o.material.opacity, curved: ge.type === 'CylinderGeometry' }); });
      if (parts.length) out.push({ it, parts });
      g.traverse(o => o.geometry && !o.geometry.userData.keep && o.geometry.dispose());
    }
    cutWalls = keepCut; labels.length = n; return out;
  }

  // ---------- public API ----------
  window.BE = {
    fx: Object.assign(fx, { hemi, sun, P3, world, host }), groundPt, mutate(f) { commit(); f(S); sel = null; multi.clear(); rebuild(); props(); }, nid, selected: () => picked().map(i => i.id), select(id) { sel = Array.isArray(id) ? null : id; multi.clear(); if (Array.isArray(id)) id.forEach(q => multi.add(q)); rebuild(); props(); }, r2, ST,
    _xy: (x, y, z) => { const q = cv.getBoundingClientRect(), v = P3(x, y, z).project(cam); return [(v.x + 1) / 2 * q.width + q.left, (1 - v.y) / 2 * q.height + q.top]; },
    _h: () => { const q = cv.getBoundingClientRect(); return handles().map(h => { const v = h.p.clone().project(cam); return { i: h.i, mid: !!h.mid, x: (v.x + 1) / 2 * q.width + q.left, y: (1 - v.y) / 2 * q.height + q.top }; }); }, // ใช้ทดสอบ
    backFlip, wallSide, labelsOn: () => showLabels, ctl: () => ctl, focusSel, solids, openDims, setDims(v) { if (v) S.dims = 1; else delete S.dims; rebuild(); }, wallLen, wallOpenings, mepLen, drawRef,
    setRef(meta, data) { S.ref = meta || undefined; REF = data || null; if (!meta) delete S.ref; drawRef(); onChange(); }, refData: () => REF,
    calibrate(f) { calCb = f; fit('top'); setTool('cal'); },
    add(list) { commit(); for (const o of list) { const idm = nid(o.type[0]); if (o.tmp) list.forEach(q => { if (q.wall === o.tmp) q.wall = idm; }); o.id = idm; delete o.tmp; S.items.push(o); } rebuild(); props(); },
    // ภาพสำหรับแผ่นแบบ: ซ่อนชิ้นที่เลือก กริด และพื้นไซต์ แล้วจัดเฟรมตามของที่แสดงจริง · คืนภาพ + ป้าย (0–1) + ขนาดจริงเมื่อเป็นภาพฉาก
    shot(kind, w, h, o = {}) { const gl = fx.pause ? fx.pause() : null, rl = RL.on, wr = !!o.real && !o.hl; if (rl !== wr) RL.set(wr); const keep = { sel, m: [...multi], hz: [...hidZ], lab: showLabels, cut: cutWalls, x: xray }, pr = R.getPixelRatio(), lay = [helpers.visible, refGroup.visible], bg = scene.background, va = viewAll; viewAll = !!S.fl && (o.all ?? (kind === 'cur' && viewAll)); sel = null; multi.clear(); showLabels = o.labels !== false; cutWalls = !!o.cut; if (o.xray !== undefined) xray = o.xray; if (o.hide) { hidZ.clear(); o.hide.forEach(z => hidZ.add(z)); } rebuild(); helpers.visible = false; if (S.items.length) refGroup.visible = false; scene.background = o.sky ? RL.bg() : new THREE.Color(0xffffff);
      if (o.hl) { const on = new Set(o.hl); world.traverse(n => { if (!n.material || on.has(n.userData.oid) || on.has(n.userData.id) && !n.userData.oid) return; if (n.isMesh) n.material = ghost; else if (n.isLine) n.material = ghostL; });
        world.traverse(n => { if (n.isMesh && n.material !== ghost && n.material && !Array.isArray(n.material) && (on.has(n.userData.oid) || on.has(n.userData.id) && !n.userData.oid)) { n.material = n.material.clone(); n.material.transparent = true; n.renderOrder = 5; } }); }
      if (o.drop) world.children.slice().forEach(g => { let y = null; g.traverse(n => { if (!y && n.userData.id) y = n.userData.id; }); if (y && o.drop.has(y)) world.remove(g); });
      const bx = new THREE.Box3(); world.children.forEach(c => { if (c.userData.dims || c.userData.ground || c.isGridHelper || c.type === 'GridHelper') c.visible = wr && !!c.userData.ground; else bx.expandByObject(c); }); if (bx.isEmpty()) bx.set(P3(0, S.site.W, 0), P3(S.site.L, 0, S.site.H)); scene.updateMatrixWorld(true);
      if (o.focus) { const f = o.focus; bx.set(P3(f[0], f[4], f[2]), P3(f[3], f[1], f[5])); }
      const c = bx.getCenter(new THREE.Vector3()), z = bx.getSize(new THREE.Vector3()), P = [...Array(8)].map((_, i) => new THREE.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z)), far = z.length() * 4 + 50; let v, ext = null;
      if (kind === 'cur' && cam === persp) { v = persp.clone(); v.aspect = w / h; } else if (kind === 'front' || kind === 'side' || kind === 'top') { const u = kind === 'side' ? z.z : z.x, t = kind === 'top' ? z.z : z.y, k = o.mpp || Math.max(u / w, t / h) * 1.02, hw = w * k / 2, hh = h * k / 2; v = new THREE.OrthographicCamera(-hw, hw, hh, -hh, .1, far); v.position.copy(c); if (kind === 'front') v.position.z += far / 2; else if (kind === 'side') v.position.x += far / 2; else { v.position.y += far / 2; v.up.set(0, 0, -1); } v.lookAt(c); ext = { a0: kind === 'side' ? -bx.max.z : bx.min.x, mpp: k, w: u, h: t, z0: bx.min.y, z1: bx.max.y }; }
      else { v = new THREE.PerspectiveCamera(30, w / h, .1, far * 6); const dir = new THREE.Vector3(...(o.dir || { iso2: [-.7, .6, .75], iso: o.focus ? [.3, 1, .62] : [.62, .58, .78] }[kind] || [.62, .58, .78])).normalize(), t = Math.tan(15 * Math.PI / 180); v.position.copy(c).add(dir); v.lookAt(c); v.updateMatrixWorld(); const rt = new THREE.Vector3().setFromMatrixColumn(v.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(v.matrixWorld, 1); let D = 0; const fitD = q => { let D = 0; for (const p of P) { const d = p.clone().sub(q), f = d.dot(dir); D = Math.max(D, f + Math.abs(d.dot(up)) / t, f + Math.abs(d.dot(rt)) / (t * w / h)); } return D; };
        const q = c.clone(); D = fitD(q); for (let n = 0; n < 6; n++) { let a = [9, -9], b = [9, -9]; for (const p of P) { const d = p.clone().sub(q), f = D - d.dot(dir), x = d.dot(rt) / f, y = d.dot(up) / f; a = [Math.min(a[0], x), Math.max(a[1], x)]; b = [Math.min(b[0], y), Math.max(b[1], y)]; } q.addScaledVector(rt, (a[0] + a[1]) / 2 * D).addScaledVector(up, (b[0] + b[1]) / 2 * D); D = fitD(q); } v.position.copy(q).addScaledVector(dir, D * 1.04); v.lookAt(q); }
      v.updateMatrixWorld(true); v.updateProjectionMatrix(); R.setPixelRatio(1); R.setSize(w, h, false); if (wr) RL.hq(v, w, h, o.n || 24); else R.render(scene, v); const pr2 = (o.pts || []).map(q => { const p = P3(...q).project(v); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }; }), url = cv.toDataURL('image/jpeg', .92), lb = labels.map(l => { const p = l[1].clone().project(v); return { s: l[0], k: l[2], x: (p.x + 1) / 2, y: (p.y + 1) / 2 }; }).filter(l => l.x > 0 && l.x < 1 && l.y > 0 && l.y < 1);
      viewAll = va; sel = keep.sel; keep.m.forEach(q => multi.add(q)); showLabels = keep.lab; cutWalls = keep.cut; xray = keep.x; hidZ.clear(); keep.hz.forEach(q => hidZ.add(q)); scene.background = bg; if (rl !== wr) RL.set(rl); scene.background = bg; [helpers.visible, refGroup.visible] = lay; R.setPixelRatio(pr); size(); rebuild(); gl && gl(); R.render(scene, cam); return { url, labels: lb, ext, pts: pr2 }; },
    visFn(hide) { const k = [...hidZ]; if (hide) { hidZ.clear(); hide.forEach(z => hidZ.add(z)); } const f = zoneVis(); hidZ.clear(); k.forEach(z => hidZ.add(z)); return f; },
    pickAt: (x, y) => pick({ clientX: x, clientY: y }), camera: () => cam, rotHandle: () => rotH(), isTop: () => cam === ortho, get: () => S, set(d) { viewAll = false; oth.clear(); S = Object.assign(blank(), d || {}); S.site = Object.assign(blank().site, S.site || {}); sel = null; multi.clear(); hidZ.clear(); undo = []; redo = []; seq = S.items.length + 1; REF = null; drawRef(); rebuild(); props(); fit('iso'); },
    template(k) { S = blank(); hidZ.clear(); seq = 1; const s = T[k](); S = s; sel = null; multi.clear(); undo = []; redo = []; REF = null; drawRef(); rebuild(); props(); fit('iso'); },
    setTool, fit, undo: doUndo, redo: doRedo, rebuild, props, boqRows, analyse, fmt, esc,
    zones: () => hidZ, setZones(ids) { hidZ.clear(); ids.forEach(i => hidZ.add(i)); rebuild(); },
    FL, whole: () => FL.whole(), viewAll: () => viewAll,
    setReal(v) { RL.set(v); rebuild(); if (REF && REF.prims) drawRef(); }, isReal: () => RL.on, toWall,
    setCut(v) { cutWalls = v; rebuild(); }, setXray(v) { xray = v; rebuild(); }, setLabels(v) { showLabels = v; rebuild(); },
    onChange(f) { onChange = f; }, snapshot: () => R.domElement.toDataURL('image/jpeg', .9),
    site(k, v) { commit(); S.site[k] = v; rebuild(); }
  };
  function toast(m) { const t = $('toast'); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
  window.BE.toast = toast;
  document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
  setTool('sel'); rebuild(); props(); fit('iso');
})();
