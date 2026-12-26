// ECO NOVA Build — นำเข้า PDF/DWG/DXF/SKP และส่งออก PDF/DWG/SKP (ทำงานในเบราว์เซอร์ทั้งหมด ไม่ส่งไฟล์ออกไปไหน)
(function () {
  const LIB = window.BLIB, BE = window.BE, r2 = v => Math.round(v * 100) / 100, IN = 39.37007874;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const V = '?v=18';
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('โหลดตัวอ่านไฟล์ไม่ได้ ตรวจอินเทอร์เน็ต')); document.head.appendChild(s); });

  // ================= นำเข้า =================
  async function readPdf(buf, pageNo = 1) {
    if (!window.pdfjsLib) { await script(PDFJS + 'pdf.min.js');
      const w = await (await fetch(PDFJS + 'pdf.worker.min.js')).blob(); pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(w); }
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise, page = await doc.getPage(Math.min(pageNo, doc.numPages));
    const v1 = page.getViewport({ scale: 1 }), sc = Math.min(3, 3200 / Math.max(v1.width, v1.height)), vp = page.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    // เส้นเวกเตอร์ของหน้า (หน่วย point, y ขึ้น) ใช้สร้างผนังอัตโนมัติ
    const O = pdfjsLib.OPS, ops = await page.getOperatorList(), segs = [], mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
    let M = v1.transform.slice(), st = [], pend = [];
    const ap = (px, py) => [M[0] * px + M[2] * py + M[4], v1.height - (M[1] * px + M[3] * py + M[5])];
    ops.fnArray.forEach((f, i) => { const a = ops.argsArray[i];
      if (f === O.save) st.push(M); else if (f === O.restore) M = st.pop() || M; else if (f === O.transform) M = mul(M, a);
      else if (f === O.paintFormXObjectBegin) { st.push(M); if (a && a[0]) M = mul(M, a[0]); } else if (f === O.paintFormXObjectEnd) M = st.pop() || M;
      else if (f === O.constructPath) { let k = 0, s = null, p = null; const q = a[1], ln = (A, B) => pend.push([A[0], A[1], B[0], B[1]]);
        for (const o of a[0]) {
          if (o === O.moveTo) { s = p = ap(q[k], q[k + 1]); k += 2; } else if (o === O.lineTo) { const n = ap(q[k], q[k + 1]); if (p) ln(p, n); p = n; k += 2; }
          else if (o === O.curveTo) { p = ap(q[k + 4], q[k + 5]); k += 6; } else if (o === O.curveTo2 || o === O.curveTo3) { p = ap(q[k + 2], q[k + 3]); k += 4; }
          else if (o === O.closePath) { if (p && s) ln(p, s); p = s; }
          else if (o === O.rectangle) { const [X, Y, W, H] = q.slice(k, k + 4), z = [ap(X, Y), ap(X + W, Y), ap(X + W, Y + H), ap(X, Y + H)]; k += 4; for (let j = 0; j < 4; j++) ln(z[j], z[(j + 1) % 4]); s = p = z[0]; } } }
      else if (f === O.endPath) pend = [];
      else if ([O.stroke, O.closeStroke, O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(f)) { if (segs.length < 400000) for (const e of pend) segs.push(...e); pend = []; }
    });
    return { kind: 'pdf', pages: doc.numPages, page: page.pageNumber, data: { img: c.toDataURL('image/jpeg', .85), w: v1.width, h: v1.height, segs: new Float32Array(segs), sl: new Uint16Array(segs.length / 4), layers: [{ name: 'PDF', c: [60, 60, 60] }] }, scale: .352778e-3 * 100, textured: true };
  }

  function readCad(buf, name, prog) {
    return new Promise((ok, no) => { const w = new Worker('cad-worker.js' + V, { type: 'module' });
      w.onerror = () => { w.terminate(); no(new Error('เปิดตัวอ่าน DWG ไม่ได้')); };
      w.onmessage = e => { const d = e.data; if (d.prog) { prog(d.prog); return; } w.terminate(); if (d.err) { no(new Error(d.err)); return; }
        const o = d.ok, n = o.sl.length, F = o.f3;
        if (F && F.length && o.f3l.length > n) { // DWG 3 มิติ
          let a = [1e18, 1e18, 1e18], b = [-1e18, -1e18, -1e18]; for (let i = 0; i < F.length; i++) { const j = i % 3; if (F[i] < a[j]) a[j] = F[i]; if (F[i] > b[j]) b[j] = F[i]; }
          const by = new Map(); o.f3l.forEach((l, i) => by.has(l) ? by.get(l).push(i) : by.set(l, [i])); const prims = [];
          for (const [l, ix] of by) { const pos = new Float32Array(ix.length * 9), c = (o.layers[l] || {}).c || [180, 180, 180]; ix.forEach((t, q) => { for (let v = 0; v < 3; v++) { const s = t * 9 + v * 3, e = q * 9 + v * 3; pos[e] = (F[s] - a[0]) / 1000; pos[e + 1] = (F[s + 2] - a[2]) / 1000; pos[e + 2] = -(F[s + 1] - a[1]) / 1000; } }); prims.push({ pos, idx: Uint32Array.from({ length: ix.length * 3 }, (_, i) => i), color: c.map(v => v / 255), alpha: 1 }); }
          ok({ kind: 'skp', data: { prims, w: (b[0] - a[0]) / 1000, h: (b[1] - a[1]) / 1000, tall: (b[2] - a[2]) / 1000, layers: [{ name: '3D', c: [60, 60, 60] }] }, scale: 1 }); return; }
        if (!n) { no(new Error('ไม่พบเส้นใน Model Space ของไฟล์นี้')); return; }
        // ตัดวัตถุที่อยู่ไกลจากแบบหลักออก แล้วเลื่อนมุมล่างซ้ายมาที่ 0,0 และแปลงเป็นเมตร
        const m = o.main, px = (m.x1 - m.x0) * .5 + 1000, py = (m.y1 - m.y0) * .5 + 1000, S = [], sl = []; let ax = 1e18, ay = 1e18, bx = -1e18, by = -1e18;
        for (let i = 0; i < n; i++) { const s = o.segs.subarray(i * 4, i * 4 + 4); if (Math.min(s[0], s[2]) < m.x0 - px || Math.max(s[0], s[2]) > m.x1 + px || Math.min(s[1], s[3]) < m.y0 - py || Math.max(s[1], s[3]) > m.y1 + py) continue;
          S.push(s[0] / 1000, -s[1] / 1000, s[2] / 1000, -s[3] / 1000); sl.push(o.sl[i]); }
        for (let i = 0; i < S.length; i += 2) { ax = Math.min(ax, S[i]); bx = Math.max(bx, S[i]); ay = Math.min(ay, S[i + 1]); by = Math.max(by, S[i + 1]); }
        for (let i = 0; i < S.length; i += 2) { S[i] -= ax; S[i + 1] -= ay; }
        ok({ kind: 'cad', data: { segs: new Float32Array(S), sl: new Uint16Array(sl), layers: o.layers.map(l => ({ name: l.name, c: l.c })), w: bx - ax, h: by - ay }, scale: 1 }); };
      w.postMessage({ buf, name }, [buf]); });
  }

  async function readSkp(buf) {
    const K = await import('./vendor/openskp.js' + V), sc = K.SkpFile.fromBuffer(new Uint8Array(buf)).buildScene(), P = sc.glbPrimitives || []; if (!P.length) throw new Error('ไม่พบพื้นผิวในไฟล์ SketchUp นี้');
    const GM = (sc.gltfMaterials || []).map(m => ((m || {}).pbrMetallicRoughness || {}).baseColorFactor), prims = []; let a = [1e18, 1e18, 1e18], b = [-1e18, -1e18, -1e18];
    for (const p of P) { const w = K.worldPositions(p); for (let i = 0; i < w.length; i += 3) for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], w[i + j]); b[j] = Math.max(b[j], w[i + j]); }
      const c = GM[p.materialIndex] || p.color || [200, 200, 200, 255], n = Math.max(c[0], c[1], c[2]) > 1 ? 255 : 1; prims.push({ w, idx: Uint32Array.from(p.indices), color: [c[0] / n, c[1] / n, c[2] / n], alpha: c[3] === undefined ? 1 : c[3] / (c[3] > 1 ? 255 : 1) }); }
    for (const q of prims) { const o = new Float32Array(q.w.length); for (let i = 0; i < o.length; i += 3) { o[i] = q.w[i] - a[0]; o[i + 1] = q.w[i + 1] - a[1]; o[i + 2] = q.w[i + 2] - b[2]; } q.pos = o; delete q.w; }
    return { kind: 'skp', data: { prims, w: b[0] - a[0], h: b[2] - a[2], tall: b[1] - a[1], layers: [{ name: 'SKP', c: [60, 60, 60] }] }, scale: 1 };
  }
  // ตัดโมเดล SketchUp ที่ระดับ z เป็นเส้นแปลน
  function slice(prims, z) {
    const S = []; for (const p of prims) for (let t = 0; t < p.idx.length; t += 3) { const q = [];
      for (let e = 0; e < 3; e++) { const i = p.idx[t + e] * 3, j = p.idx[t + (e + 1) % 3] * 3, za = p.pos[i + 1] - z, zb = p.pos[j + 1] - z; if (za < 0 === zb < 0) continue; const f = za / (za - zb); q.push(p.pos[i] + f * (p.pos[j] - p.pos[i]), -(p.pos[i + 2] + f * (p.pos[j + 2] - p.pos[i + 2]))); }
      if (q.length === 4) S.push(...q); } return new Float32Array(S);
  }

  // ---------- เส้นคู่ขนาน → ผนัง ----------
  function detectWalls(segs, sl, off, k, h, o = {}) {
    const tmin = o.tmin || .04, tmax = o.tmax || .35, lines = [];
    for (let i = 0; i < segs.length / 4; i++) { if (off.has(sl ? sl[i] : 0)) continue; let [x1, y1, x2, y2] = [segs[i * 4] * k, segs[i * 4 + 1] * k, segs[i * 4 + 2] * k, segs[i * 4 + 3] * k]; const L = Math.hypot(x2 - x1, y2 - y1); if (L < .02) continue;
      let a = Math.atan2(y2 - y1, x2 - x1); if (a < -1e-3) a += Math.PI; if (a >= Math.PI - 2e-2) a -= Math.PI; const ad = Math.round(a / Math.PI * 360) / 2; lines.push([ad, x1, y1, x2, y2]); }
    const G = new Map(); for (const [ad, x1, y1, x2, y2] of lines) { const a = ad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), d = (-(x1 * s) + y1 * c + -(x2 * s) + y2 * c) / 2, u = x1 * c + y1 * s, v = x2 * c + y2 * s; let g = G.get(ad); if (!g) G.set(ad, g = []); g.push([d, Math.min(u, v), Math.max(u, v)]); }
    const W = [];
    for (const [ad, g] of G) {
      // รวมเส้นที่ต่อกันบนแนวเดียวกัน
      g.sort((p, q) => p[0] - q[0]); const rows = []; let cur = null;
      for (const e of g) { if (!cur || e[0] - cur.d > .006) rows.push(cur = { d: e[0], s: [] }); cur.s.push([e[1], e[2]]); }
      for (const r of rows) { r.s.sort((p, q) => p[0] - q[0]); const m = []; for (const e of r.s) { const l = m[m.length - 1]; if (l && e[0] <= l[1] + .015) l[1] = Math.max(l[1], e[1]); else m.push(e.slice()); } r.s = m.filter(e => e[1] - e[0] >= .15); r.free = r.s.map(e => e.slice()); }
      const cand = [];
      for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) { const t = rows[j].d - rows[i].d; if (t > tmax) break; if (t < tmin) continue; for (const p of rows[i].s) for (const q of rows[j].s) { const u = Math.max(p[0], q[0]), v = Math.min(p[1], q[1]); if (v - u >= Math.max(.3, t * 1.5)) cand.push([v - u, i, j, u, v, t]); } if (cand.length > 200000) break; }
      cand.sort((p, q) => q[0] - p[0] || p[5] - q[5]);
      const used = rows.map(() => []), clear = (i, u, v) => used[i].every(e => Math.min(e[1], v) - Math.max(e[0], u) < .1);
      const out = []; for (const [, i, j, u, v, t] of cand) if (clear(i, u, v) && clear(j, u, v)) { used[i].push([u, v]); used[j].push([u, v]); out.push({ d: (rows[i].d + rows[j].d) / 2, u, v, t }); }
      // เชื่อมช่องว่าง: ช่องสั้น = ผนังตัดกัน, ช่อง 0.6–2.6 ม. = ช่องประตู
      out.sort((p, q) => Math.abs(p.d - q.d) > .03 ? p.d - q.d : p.u - q.u); const mg = [];
      for (const w of out) { const l = mg[mg.length - 1], gap = l ? w.u - l.v : 9; if (l && Math.abs(l.d - w.d) <= .03 && Math.abs(l.t - w.t) < .03 && gap > -.01 && (gap <= .4 || (gap >= .6 && gap <= 2.6))) { if (gap >= .6) l.op.push([l.v, w.u]); l.v = w.v; } else mg.push({ ...w, op: [] }); }
      const a = ad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      for (const w of mg) if (w.v - w.u >= .4) W.push({ x1: w.u * c - w.d * s, y1: w.u * s + w.d * c, x2: w.v * c - w.d * s, y2: w.v * s + w.d * c, t: w.t, op: w.op.map(e => [(e[0] + e[1]) / 2 - w.u, e[1] - e[0]]) });
    }
    W.sort((p, q) => Math.hypot(q.x2 - q.x1, q.y2 - q.y1) - Math.hypot(p.x2 - p.x1, p.y2 - p.y1)); const list = [], m = BE.get().ref || {}, ox = m.x || 0, oy = m.y || 0;
    // ต่อปลายผนังให้ชนแนวผนังที่ตั้งฉาก
    for (const w of W) for (const e of [['x1', 'y1', 'x2', 'y2'], ['x2', 'y2', 'x1', 'y1']]) { let b = null; const dx = w[e[0]] - w[e[2]], dy = w[e[1]] - w[e[3]], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      for (const q of W) { if (q === w) continue; const qx = q.x2 - q.x1, qy = q.y2 - q.y1, den = ux * qy - uy * qx; if (Math.abs(den) < .3 * Math.hypot(qx, qy)) continue; const rx = q.x1 - w[e[0]], ry = q.y1 - w[e[1]], tt = (rx * qy - ry * qx) / den, f = (rx * uy - ry * ux) / den, pad = .25 / Math.hypot(qx, qy); if (tt > -.02 && tt < .3 && f > -pad && f < 1 + pad && (b === null || tt < b)) b = tt; }
      if (b) { w[e[0]] += ux * b; w[e[1]] += uy * b; if (e[0] === 'x1') w.op.forEach(z => z[0] += b); } }
    W.slice(0, o.max || 600).forEach((w, i) => { const mat = w.t <= .07 ? 'iso50' : w.t <= .125 ? 'iso100' : w.t <= .175 ? 'brick' : 'conc', tmp = 'T' + i; list.push({ type: 'wall', tmp, mat, t: Math.round(w.t * 1000) / 1000, h, x1: r2(w.x1 + ox), y1: r2(w.y1 + oy), x2: r2(w.x2 + ox), y2: r2(w.y2 + oy) });
      w.op.forEach(([pos, wd]) => list.push({ type: 'open', kind: 'door', wall: tmp, pos: r2(pos), w: r2(wd), h: Math.min(2.1, h), sill: 0, fire: false, swing: 'สวิง' })); });
    return { list, total: W.length };
  }

  // ================= แผ่นแบบ 2 มิติ (ใช้ร่วมกัน PDF/DWG) หน่วย มม. บนกระดาษ A3 =================
  const LAY = { 'G-BORDER': [7, '#000', .35], 'G-GRID': [8, '#777', .18], 'G-SYMB': [2, '#000', .25], 'G-REVS': [1, '#dc2626', .4], 'A-WALL': [1, '#000', .5], 'A-DOOR': [2, '#1d4ed8', .25], 'A-WIND': [4, '#0891b2', .25], 'A-FURN': [9, '#555', .18], 'A-TEXT': [3, '#111', .18], 'A-DIM': [8, '#444', .15], 'E-LIGHT': [50, '#a16207', .2], 'E-POWER': [10, '#b91c1c', .25], 'SN-COLD': [140, '#2563eb', .35], 'SN-HOT': [1, '#dc2626', .35], 'SN-WASTE': [90, '#4d7c0f', .35], 'M-DUCT': [3, '#15803d', .3], 'M-PIPE': [130, '#0e7490', .3], 'M-EQPM': [150, '#0f766e', .25], 'F-FIRE': [240, '#be123c', .3], '3D-MASS': [252, '#888', .18] };
  const sysLay = { cw: 'SN-COLD', hw: 'SN-HOT', san: 'SN-WASTE', vent: 'SN-WASTE', rain: 'SN-WASTE', pw: 'E-POWER', tray: 'E-POWER', data: 'E-POWER', ladder: 'E-POWER', mesh: 'E-POWER', wway: 'E-POWER', trunk: 'E-POWER', busway: 'E-POWER', rsc: 'E-POWER', pvc: 'E-POWER', hdpe: 'E-POWER', flex: 'E-POWER', sa: 'M-DUCT', ra: 'M-DUCT', ea: 'M-DUCT', fp: 'F-FIRE' };
  const catLay = { ele: 'E-POWER', ex: 'E-POWER', hvac: 'M-EQPM', clean: 'M-EQPM', util: 'M-EQPM', fire: 'F-FIRE' };
  const eqLay = k => (LIB.items[k] || {}).lm || /panel|tbar|hibay|light|^dl$|flood|switch|exsw/.test(k) ? 'E-LIGHT' : catLay[(LIB.items[k] || {}).cat] || 'A-FURN';
  const PW = 420, PH = 297;
  const today = () => new Date().toLocaleDateString('en-GB');
  // วัดและตัดบรรทัดตามความกว้างจริง (มม.)
  let mc = null; const mm = (t, h) => { mc ??= document.createElement('canvas').getContext('2d'); mc.font = `${h > 3.5 ? 700 : 500} ${h * 13.5}px ${FONT}`; return mc.measureText(t).width / 10; };
  const segm = window.Intl && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  function wrap(t, w, h, max = 9) { const out = []; let l = ''; for (const q of segm ? [...segm.segment(String(t ?? ''))].map(x => x.segment) : String(t ?? '').split(/(?= )/)) { if (mm(l + q, h) > w && l) { out.push(l.trim()); l = q; } else l += q; } if (l.trim()) out.push(l.trim()); if (out.length > max) { out.length = max; let z = out[max - 1]; while (z && mm(z + '…', h) > w) z = z.slice(0, -1); out[max - 1] = z + '…'; } return out.length ? out : ['']; }
  let logo = null; const loadLogo = async () => { if (logo) return logo; const im = new Image(); im.src = 'logo.png'; try { await im.decode(); logo = im; } catch (e) {} return logo; };
  function frame(P, title, no, scaleTxt) {
    const S = BE.get(), I = S.info || {}, line = (x1, y1, x2, y2, l = 'G-BORDER') => P.push({ t: 'line', l, p: [[x1, y1], [x2, y2]] }), txt = (s, x, y, h, a = 0, l = 'G-BORDER') => P.push({ t: 'text', l, s: String(s), x, y, h, a });
    P.push({ t: 'poly', l: 'G-BORDER', w: 1, p: [[8, 8], [PW - 8, 8], [PW - 8, PH - 8], [8, PH - 8]] }); const x = PW - 78, W = 70; line(x, 8, x, PH - 8);
    let y = 8; const cell = (lab, v, h, sz = 3, w = W, dx = 0) => { txt(lab, x + dx + 2, y + h - 3.4, 1.9); wrap(v, w - 4, sz, h > 13 ? 2 : 1).reverse().forEach((q, i) => txt(q, x + dx + 2, y + 2.4 + i * sz * 1.7, sz)); }, next = h => { y += h; line(x, y, PW - 8, y); }, two = (a, b, h, sa, sb) => { cell(a[0], a[1], h, sa, W / 2); cell(b[0], b[1], h, sb ?? sa, W / 2, W / 2); line(x + W / 2, y, x + W / 2, y + h); next(h); };
    two(['แผ่นที่', no], ['ฉบับที่ (Rev.)', I.rev || '0'], 14, 6.4, 4); two(['มาตราส่วน', scaleTxt], ['วันที่', today()], 11, 2.7); two(['ออกแบบ / เขียน', I.by || ''], ['ตรวจ / อนุมัติ', ''], 13, 2.6);
    cell('ชื่อแบบ', title, 13, 3.6); next(13); if (I.site) { cell('สถานที่', I.site, 12, 2.4); next(12); } if (I.client) { cell('ลูกค้า', I.client, 12, 2.6); next(12); } cell('โครงการ', S.name, 17, 3.6); next(17);
    const lg = logo && logo.width ? 12 * logo.width / logo.height : 0; if (lg) P.push({ t: 'img', l: 'G-BORDER', im: logo, x: x + 2, y: y + 2, w: Math.min(lg, 16), h: 12 * Math.min(1, 16 / lg) }); const lx = x + (lg ? 20 : 2); ['ECO NOVA ENGINEERING', 'CO., LTD.'].reverse().forEach((q, i) => txt(q, lx, y + 7.4 + i * 4, 2.5)); txt('โทร 098-832-5768', lx, y + 2.4, 2); next(16);
    txt('แบบเบื้องต้น ยังไม่ใช่แบบก่อสร้าง', x + 2, y + 5.6, 2.6); txt('ต้องให้วิศวกรผู้มีใบอนุญาตตรวจก่อนใช้งาน', x + 2, y + 1.8, 2); next(10); return { x, y };
  }
  const fitT = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  // แยกแผ่นตามระบบ: all / A สถาปัตย์ / E ไฟฟ้า / SN ประปา / M ปรับอากาศและอื่น ๆ
  const DISC = { A: ['แปลนพื้นและอุปกรณ์', 'A-01'], S: ['แปลนโครงสร้าง', 'S-01'], E: ['แปลนไฟฟ้า', 'E-01'], SN: ['แปลนประปาและสุขาภิบาล', 'SN-01'], M: ['แปลนปรับอากาศและ Utility', 'M-01'], F: ['แปลนดับเพลิงและทางหนีไฟ', 'F-01'] };
  const sysD = s => LIB.isElec(s) ? 'E' : ['cw', 'hw', 'san', 'vent', 'rain'].includes(s) ? 'SN' : 'M';
  const small = s => ['ele', 'ex'].includes(s.cat) && !s.panel && s.w * s.d < .2;
  const discs = (vis = () => true) => { const it = BE.get().items.filter(i => i.st !== 'demo' && vis(i)), o = ['A']; for (const d of ['S', 'E', 'SN', 'M', 'F']) if (it.some(i => i.type === 'mep' ? sysD(i.sys) === d : i.type === 'eq' && relev(d, i.k) && (d !== 'E' || ['ele', 'ex'].includes((LIB.items[i.k] || {}).cat)))) o.push(d); return o; };
  const relev = (d, k) => { const s = LIB.items[k] || {}; return d === 'S' ? s.cat === 'str' && !s.ceil : d === 'A' ? !s.ceil && !s.hi && !small(s) && !['mh', 'gtrap', 'fd', 'roofs', 'purlin', 'ibeam', 'beam', 'foot', 'smoke', 'heatd', 'mcp', 'bell', 'spr', 'bidet', 'dpg'].includes(k) : d === 'F' ? s.cat === 'fire' || ['exit', 'exexit', 'exit2', 'exitlow', 'emdl', 'flamed', 'emlight', 'al_dmg203', 'eyewash', 'gasdet', 'exbell'].includes(k) : d === 'E' ? ['ele', 'ex'].includes(s.cat) || (s.load || 0) >= .5 : d === 'SN' ? s.fu || s.sn || /^(fd|mh|gtrap|meter|pump|tank|wwt|heater|boost|filt|ro|hwt|sump)$/.test(k) : ['hvac', 'clean'].includes(s.cat) || s.cat === 'util' || k === 'exac' || k === 'exfanx'; };
  // ตัดเส้นให้อยู่ในกรอบโซน
  const clip = (a, b, c) => { if (!c) return [0, 1]; let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]]; for (const [p, q] of [[-d[0], a[0] - c[0]], [d[0], c[2] - a[0]], [-d[1], a[1] - c[1]], [d[1], c[3] - a[1]]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } return t0 < t1 ? [t0, t1] : null; };
  // ป้ายอุปกรณ์และประตูต้องไม่ทับกัน: ชื่อห้องอยู่กับที่ ป้ายอื่นขยับหาที่ว่างใกล้สุดพร้อมเส้นโยง
  function unlap(P) { const bb = (t, x = t.x, y = t.y) => { const w = mm(t.s, t.h) + .6, h = t.h * 1.5, a = t.a === 1 ? x - w / 2 : t.a === 2 ? x - w : x; return t.rot ? [x - h, y - w / 2, x + .4, y + w / 2] : [a, y - .5, a + w, y + h]; }, hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], T = P.filter(p => p.t === 'text' && p.x < PW - 80 && p.y > 16), mv = t => t.a === 1 && t.h <= 2.6 && !(t.l === 'A-TEXT' && t.h > 2.4) && t.l !== 'A-DIM' && t.l !== 'G-GRID' && String(t.s).length > 3 && !/ตร\.ม\./.test(t.s), done = T.filter(t => !mv(t)).map(t => bb(t)); for (const t of T.filter(mv).sort((a, b) => !!b.rot - !!a.rot)) { let b = bb(t); if (done.some(d => hit(b, d))) { const x0 = t.x, y0 = t.y; t.rot = 0; let ok = 0; for (let r = 3; r < 34 && !ok; r += 2.5) for (let k = 0; k < 16; k++) { const x = x0 + r * 1.3 * Math.cos(k * Math.PI / 8 + .2), y = y0 + r * Math.sin(k * Math.PI / 8 + .2), c = bb(t, x, y); if (c[2] > PW - 82 || c[0] < 12 || c[1] < 24 || done.some(d => hit(c, d))) continue; t.x = x; t.y = y; b = c; ok = 1; if (r > 5) P.push({ t: 'line', l: 'A-DIM', p: [[x0, y0], [Math.min(Math.max(x0, c[0]), c[2]), y0 < y ? c[1] : c[3]]] }); break; } } done.push(b); } }
  function plan(dc = 'A', o2 = {}) { const vis = o2.vis || (() => true), crop = o2.crop, cb = crop && [crop[0] - .6, crop[1] - .6, crop[2] + .6, crop[3] + .6];
    const S = BE.get(), P = [], it = S.items.filter(i => i.st !== 'demo' && vis(i) && (i.type !== 'mep' || (dc === 'all' || sysD(i.sys) === dc)) && (i.type !== 'eq' || (dc === 'all' || relev(dc, i.k)) && !(S.fl && dc !== 'M' && (i.z ?? 0) > S.site.H))); let [ax, ay, bx, by] = crop || [0, 0, S.site.L, S.site.W];
    const ext = (x, y) => { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); };
    S.items.forEach(i => { if (!vis(i)) return; if (crop && i.type !== 'eq') return; if (i.type === 'wall') { ext(i.x1, i.y1); ext(i.x2, i.y2); } if (i.type === 'mep') i.pts.forEach(p => ext(...p)); if (i.type === 'eq') { const s = LIB.items[i.k] || {}, r = Math.max(i.w ?? s.w, i.d ?? s.d) / 2; ext(i.x - r, i.y - r); ext(i.x + r, i.y + r); } });
    const aw = PW - 78 - 8 - 52, ah = PH - 16 - 52, N = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 2000].find(n => (bx - ax) * 1000 / n <= aw && (by - ay) * 1000 / n <= ah) || 5000, k = 1000 / N;
    const ox = 8 + 30 + (aw - (bx - ax) * k) / 2 - ax * k, oy = 8 + 24 + (ah - (by - ay) * k) / 2 - ay * k, q = (x, y) => [ox + x * k, oy + y * k];
    const L = (l, ...p) => P.push({ t: 'line', l, p: p.map(e => q(...e)) }), C = (l, ...p) => P.push({ t: 'poly', l, p: p.map(e => q(...e)) }), T = (l, s, x, y, h, a = 1, rot = 0) => { const [X, Y] = q(x, y); P.push({ t: 'text', l, s: String(s), x: X, y: Y, h, a, rot }); };
    // กริด
    // แนวกริด: ตามช่วงเสาที่ตั้งไว้ ไม่เช่นนั้นใช้ขอบห้อง · เลขกริดคงเดิมทุกแผ่น
    const axes = (len, bay, ed) => { const o = [0]; if (bay > .5) for (let v = bay; v < len - .01; v += bay) o.push(r2(v)); else ed.sort((a, b) => a - b).forEach(v => { if (v > o[o.length - 1] + .8 && v < len - .8) o.push(r2(v)); }); o.push(len); return o.map((v, i) => ({ v, i })); }, rm = S.items.filter(i => i.type === 'room');
    const pick = (A, lo, hi) => { let l = -1e9; return A.filter(a => a.v >= lo - .3 && a.v <= hi + .3).filter((a, i, q) => { if ((a.v - l) * k < 8 && i) return false; if (i && i < q.length - 1 && (q[q.length - 1].v - a.v) * k < 8) return false; l = a.v; return true; }); };
    const X = pick(axes(S.site.L, +S.site.bayX || 0, rm.flatMap(r => [r.x, r.x + r.w])), ax, bx), Y = pick(axes(S.site.W, +S.site.bayY || 0, rm.flatMap(r => [r.y, r.y + r.d])), ay, by), e = 14 / k, dm = 6 / k;
    const bub = (x, y, s) => { const [cx, cy] = q(x, y); P.push({ t: 'circle', l: 'G-GRID', x: cx, y: cy, r: 3.6 }, { t: 'text', l: 'G-GRID', s, x: cx, y: cy - 1.3, h: 3, a: 1 }); };
    X.forEach(({ v: x, i }) => { L('G-GRID', [x, ay - 4 / k], [x, by + e]); bub(x, by + e + 3.6 / k, String(i + 1)); }); Y.forEach(({ v: y, i }) => { L('G-GRID', [ax - e, y], [bx + 4 / k, y]); let n = i, s = ''; do { s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); bub(ax - e - 3.6 / k, y, s); });
    const dimX = (x1, x2, y) => { L('A-DIM', [x1, y], [x2, y]); for (const x of [x1, x2]) { const [a, b] = q(x, y); P.push({ t: 'line', l: 'A-DIM', p: [[a - 1, b - 1], [a + 1, b + 1]] }); } T('A-DIM', Math.round((x2 - x1) * 1000).toLocaleString('en-US'), (x1 + x2) / 2, y + 1 / k, 2.2); };
    const dimY = (y1, y2, x) => { L('A-DIM', [x, y1], [x, y2]); for (const y of [y1, y2]) { const [a, b] = q(x, y); P.push({ t: 'line', l: 'A-DIM', p: [[a - 1, b - 1], [a + 1, b + 1]] }); } T('A-DIM', Math.round((y2 - y1) * 1000).toLocaleString('en-US'), x - 1 / k, (y1 + y2) / 2, 2.2, 1, 90); };
    for (const [A, f, b] of [[X, dimX, by], [Y, dimY, ax]]) { const g = A === X ? 1 : -1; for (let i = 1; i < A.length; i++) f(A[i - 1].v, A[i].v, b + g * dm); if (A.length > 2) f(A[0].v, A[A.length - 1].v, b + g * (dm + 4.5 / k)); }
    // เส้นบอกระยะ: ชิ้นที่เลือกมาร์คไว้ หรือทั้งหมดเมื่อเปิดปุ่มมาร์คระยะ
    const D2 = (a, b, off, txt) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) return; const c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, n = [-s * off / k, c * off / k], A = [a[0] + n[0], a[1] + n[1]], B = [b[0] + n[0], b[1] + n[1]]; L('A-DIM', A, B); for (const [p, e] of [[a, A], [b, B]]) { if (Math.abs(off) > .5) L('A-DIM', p, e); const [x, y] = q(...e); P.push({ t: 'line', l: 'A-DIM', p: [[x - .9, y - .9], [x + .9, y + .9]] }); } let g = Math.atan2(s, c) * 180 / Math.PI, f = 1; if (g > 91 || g <= -89) { g += 180; f = -1; } const m = [(A[0] + B[0]) / 2 - s * f * 1 / k, (A[1] + B[1]) / 2 + c * f * 1 / k]; T('A-DIM', txt || Math.round(l * 1000).toLocaleString('en-US'), ...m, l * k < 9 ? 1.5 : 1.9, 1, g); };
    const dims = () => { const all = S.dims, on = i => all || i.dim; it.forEach(i => { if (i.type === 'dim') D2([i.x1, i.y1], [i.x2, i.y2], 0); if (dc !== 'A' && dc !== 'all' && i.type !== 'mep') return;
      if (i.type === 'open') { const w = S.items.find(q => q.id === i.wall); if (!w || !(on(i) || w.dim)) return; const M = BE.openDims(i), t = (w.t || .1) / 2 * k + 3.4; M.h.forEach(m => D2(m[0], m[1], -t)); const c = [(M.h[1][0][0] + M.h[1][1][0]) / 2, (M.h[1][0][1] + M.h[1][1][1]) / 2], n = [M.n[0] * (t + 3.4) / k, M.n[1] * (t + 3.4) / k]; T('A-DIM', `${r2(i.w)}×${r2(i.h)}${i.kind === 'window' ? ' = ' + r2(i.w * i.h) + ' ตร.ม.' : ''}`, c[0] - n[0], c[1] - n[1], 1.5); }
      if (i.type === 'mep' && (i.dim || all && LIB.isTray(i.sys))) { const sy = LIB.systems[i.sys], z = i.size || sy.size; for (let j = 1; j < i.pts.length; j++) D2(i.pts[j - 1], i.pts[j], (sy.shape !== 'round' ? z / 2000 * k : 0) + 3); if (LIB.isTray(i.sys)) { const e = i.pts[i.pts.length - 1]; T('A-DIM', `ยาว ${r2(BE.mepLen(i))} ม. × ${z} มม. = ${r2(BE.mepLen(i) * z / 1000)} ตร.ม.`, e[0], e[1] - 4 / k, 1.7); } }
      if (i.type === 'room' && i.dim) { const G = LIB.geo.pts(i); if (G.length < 13) G.forEach((a, j) => D2(a, G[(j + 1) % G.length], 5)); else D2([i.x, i.y + i.d / 2], [i.x + i.w, i.y + i.d / 2], 0, `Ø ${Math.round(i.w * 1000).toLocaleString('en-US')}`); }
      if (i.type === 'wall' && i.dim && !BE.wallOpenings(i).length) D2([i.x1, i.y1], [i.x2, i.y2], -(i.t || .1) / 2 * k - 3.4); }); };
    it.filter(i => i.type === 'room' && i.poly).forEach(r => C('A-FURN', ...LIB.geo.pts(r)));
    // ผนังและช่องเปิด
    it.filter(i => i.type === 'wall').forEach(w => { const len = BE.wallLen(w); if (len < .01) return; const c = (w.x2 - w.x1) / len, s = (w.y2 - w.y1) / len, t = (w.t || .1) / 2, at = (d, o) => [w.x1 + c * d - s * o, w.y1 + s * d + c * o]; let cur = 0; const cp = clip([w.x1, w.y1], [w.x2, w.y2], cb); if (!cp) return; const lo = cp[0] * len, hi = cp[1] * len, ops = BE.wallOpenings(w).filter(o => o.pos > lo && o.pos < hi), seg = (a, b) => (a = Math.max(a, lo), b = Math.min(b, hi), b - a > .005) && C('A-WALL', at(a, -t), at(b, -t), at(b, t), at(a, t));
      ops.forEach(o => { const a = Math.max(0, o.pos - o.w / 2), b = Math.min(len, o.pos + o.w / 2); seg(cur, a); cur = b; if (o.label) T('A-DOOR', fitT(o.label, 26), ...at((a + b) / 2, -t - 2.4 / k), 2, 1, Math.abs(s) > .7 ? 90 : 0); const cd = (o.label ? 6 : 3.2) / k, pt = window.BMD.planOf(o.swing);
        if (o.kind === 'window') { C('A-WIND', at(a, -t), at(b, -t), at(b, t), at(a, t)); L('A-WIND', at(a, 0), at(b, 0)); }
        else if (pt === 'ม้วน') { for (let j = 0; j < 8; j++) L('A-DOOR', at(a + (b - a) * j / 8, 0), at(a + (b - a) * (j + .55) / 8, 0)); T('A-DOOR', /ริ้ว/.test(o.swing) ? 'PVC' : /Sectional/.test(o.swing) ? 'OH' : /เร็ว/.test(o.swing) ? 'HS' : 'RS', ...at((a + b) / 2, -t - cd), 1.8); }
        else if (pt === 'เฟี้ยม') { const n = Math.max(4, Math.round((b - a) / .6)), u = (b - a) / n; for (let j = 0; j < n; j++) L('A-DOOR', at(a + j * u, t + (j % 2 ? .18 : 0)), at(a + (j + 1) * u, t + (j % 2 ? 0 : .18))); T('A-DOOR', 'BF', ...at((a + b) / 2, -t - cd), 1.8); }
        else if (pt === 'หมุน') { const r = (b - a) / 2, c = [...Array(25)].map((_, j) => at((a + b) / 2 + r * Math.cos(j * Math.PI / 12), r * Math.sin(j * Math.PI / 12))); P.push({ t: 'line', l: 'A-DOOR', p: c.map(z => q(...z)) }); for (const g of [.6, 2.17]) L('A-DOOR', at((a + b) / 2 + r * Math.cos(g), r * Math.sin(g)), at((a + b) / 2 - r * Math.cos(g), -r * Math.sin(g))); }
        else if (pt === 'ช่องเปิด') { L('A-DOOR', at(a, -t), at(b, -t)); L('A-DOOR', at(a, t), at(b, t)); }
        else if (pt === 'สวิงคู่') { const r = (b - a) / 2; for (const [e, g] of [[a, 1], [b, -1]]) { const arc = []; L('A-DOOR', at(e, t), at(e, t + r)); for (let j = 0; j <= 8; j++) { const z = j / 8 * Math.PI / 2; arc.push(at(e + g * r * Math.sin(z), t + r * Math.cos(z))); } P.push({ t: 'line', l: 'A-DOOR', p: arc.map(z => q(...z)) }); } if (o.fire) T('A-DOOR', 'FD', ...at((a + b) / 2, -t - cd), 1.8); }
        else if (pt === 'บานเลื่อน') { L('A-DOOR', at(a, t + .04), at(b, t + .04)); { const pk = 2 * a - b >= 0 || b + b - a > len; L('A-DOOR', at(pk ? 2 * a - b : a, t + .08), at(pk ? b : 2 * b - a, t + .08)); } T('A-DOOR', o.fire ? 'FD-S' : 'SD', ...at((a + b) / 2, -t - cd), 1.8); }
        else { const r = b - a, arc = []; L('A-DOOR', at(a, t), at(a, t + r)); for (let j = 0; j <= 10; j++) { const g = j / 10 * Math.PI / 2; arc.push(at(a + r * Math.sin(g), t + r * Math.cos(g))); } P.push({ t: 'line', l: 'A-DOOR', p: arc.map(z => q(...z)) }); if (o.fire) T('A-DOOR', 'FD', ...at((a + b) / 2, -t - cd), 1.8); } }); seg(cur, len); });
    // อุปกรณ์: วาดกรอบ + เลขอ้างอิงตาราง
    const legend = [], num = {}; it.filter(i => i.type === 'eq').forEach(i => { const sp = LIB.items[i.k]; if (!sp) return; const w = (i.w ?? sp.w) / 2, d = (i.d ?? sp.d) / 2, a = -(i.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [i.x + u * c - v * s, i.y + u * s + v * c], l = eqLay(i.k);
      const phys = !sp.panel && !['ele', 'ex'].includes(sp.cat) && window.BMD.has(i.k); if (phys) { const fa = BE.backFlip(i, w * 2, d * 2), fr = fa === 90 ? (a, b) => [b, -a] : fa === 180 ? (a, b) => [-a, -b] : fa === 270 ? (a, b) => [-b, a] : (a, b) => [a, b], mn = Math.max(.025, .9 / k); window.BMD.top(i.k, w * 2, d * 2, i.h ?? sp.h, mn).forEach(p => C(l, ...p.map(e => at(...fr(e[0], e[1]))))); } else if (sp.shape === 'cyl') { const [x, y] = q(i.x, i.y); P.push({ t: 'circle', l, x, y, r: w * k }); } else C(l, at(-w, -d), at(w, -d), at(w, d), at(-w, d)); if (sp.ceil && !phys) { L(l, at(-w, -d), at(w, d)); L(l, at(-w, d), at(w, -d)); } if (sp.panel) { P.push({ t: 'poly', l, fill: 1, p: [at(-w, -d), at(w, -d), at(w, d)].map(e => q(...e)) }); const [X, Y] = q(i.x, i.y); P.push({ t: 'text', l, s: i.label || sp.name, x: X, y: Y + 3, h: 2.4, a: 1 }); }
      if (!num[i.k]) { num[i.k] = legend.length + 1; legend.push([i.k, 0]); } legend[num[i.k] - 1][1] += i.qty || 1; if (sp.panel) return; const big = 2 * Math.max(w, d) * k; if (big < 2.4) { const [x, y] = q(i.x, i.y); P.push({ t: 'circle', l, x, y, r: 1.2 }); }
      if (i.label && big > 1) T(l, fitT(i.label, 24), i.x, i.y - .8 / k, 2.1); else T(l, num[i.k], i.x, i.y - .65 / k, big < 2.4 ? 1.3 : 1.6); if (dc === 'E' && sp.lm) T(l, '+' + r2(i.z ?? sp.z).toFixed(2), i.x, i.y - (Math.max(d * k, 1.2) + 2.2) / k, 1.5); });
    it.filter(i => i.type === 'ink').forEach(n => P.push({ t: 'line', l: 'G-REVS', p: n.pts.map(p => q(p[0], p[1])) }));
    it.filter(i => i.type === 'note').forEach(n => { const [x, y] = q(n.x, n.y); P.push({ t: 'circle', l: 'A-TEXT', x, y, r: .7 }, { t: 'line', l: 'A-TEXT', p: [[x, y], [x + 4, y + 4], [x + 7, y + 4]] }, { t: 'text', l: 'A-TEXT', s: n.text || '', x: x + 7.6, y: y + 3.2, h: 2.2, a: 0 }); });
    it.filter(i => i.type === 'mep').flatMap(m => { if (!cb) return [m]; const o = []; let c = null; for (let j = 1; j < m.pts.length; j++) { const a = m.pts[j - 1], b = m.pts[j], g = clip(a, b, cb); if (!g) { c = null; continue; } const f = t => a.map((v, i) => v + (b[i] - v) * t); if (!c || g[0] > 0) o.push({ ...m, pts: c = [f(g[0])] }); c.push(f(g[1])); if (g[1] < 1) c = null; } return o; }).forEach(m => { const l = sysLay[m.sys] || 'M-PIPE', sy = LIB.systems[m.sys]; const sz = (m.size || sy.size) / 2000; P.push({ t: 'line', l, w: 1, p: m.pts.map(z => q(...z)) }); if (sy.shape !== 'round') for (let j = 1; j < m.pts.length; j++) { const [a, b] = [m.pts[j - 1], m.pts[j]], g = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / g * sz, ny = (b[0] - a[0]) / g * sz; for (const f of [1, -1]) L(l, [a[0] + nx * f, a[1] + ny * f], [b[0] + nx * f, b[1] + ny * f]); }
      let bi = 1, bl = 0; for (let j = 1; j < m.pts.length; j++) { const g = Math.hypot(m.pts[j][0] - m.pts[j - 1][0], m.pts[j][1] - m.pts[j - 1][1]); if (g > bl) { bl = g; bi = j; } } const a = m.pts[bi - 1], b = m.pts[bi], ver = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]), o = (sy.shape !== 'round' ? sz : 0) + 1 / k; if (bl * k > 7 && !/s$/.test(m.cir || '')) T(l, m.cir ? m.cir : `${m.sys.toUpperCase()} ${sy.shape === 'round' ? 'Ø' : ''}${m.size || sy.size} ${m.z < 0 ? '' : '+'}${r2(m.z).toFixed(2)}`, (a[0] + b[0]) / 2 - (ver ? o : 0), (a[1] + b[1]) / 2 + (ver ? 0 : o), 1.7, 1, ver ? 90 : 0); });
    it.filter(i => i.type === 'room').forEach(r => { T('A-TEXT', r.name || LIB.rooms[r.cls].name, LIB.geo.mid(r)[0], LIB.geo.mid(r)[1] + .8 / k, 2.6); T('A-TEXT', `${r2(LIB.geo.area(r)).toLocaleString('en-US')} ตร.ม. · สูง ${r2(r.h || S.site.H)} ม.`, LIB.geo.mid(r)[0], LIB.geo.mid(r)[1] - 2.6 / k, 2); if (r.floor && r.floor !== 'room' && dc === 'A') T('A-TEXT', 'พื้น: ' + (LIB.floors[r.floor] || { name: 'สีเลือกเอง' }).name + (r.lv ? `  FFL ${r.lv > 0 ? '+' : ''}${r2(r.lv).toFixed(2)}` : ''), LIB.geo.mid(r)[0], LIB.geo.mid(r)[1] - 5.6 / k, 1.8); });
    dims();
    // ระดับพื้น ทิศเหนือ ตาราง
    { const [x, y] = [18, 16]; P.push({ t: 'poly', l: 'G-SYMB', p: [[x, y], [x - 2, y + 3], [x + 2, y + 3]] }, { t: 'text', l: 'G-SYMB', s: (S.fl && S.fl.cur ? '+' + BE.FL.base(S.fl.cur).toFixed(2) : '+0.00'), x: x + 4, y: y + .6, h: 2.6, a: 0 }, { t: 'text', l: 'G-SYMB', s: (DISC[dc] || ['แปลนพื้น'])[0] + (o2.zone ? ' · ' + o2.zone : '') + '  มาตราส่วน 1:' + N, x: 42, y: 13, h: 4, a: 0 }); }
    const f = frame(P, ...(q => [q[0] + (o2.fn || ''), q[1] + (o2.fs || '')])(DISC[dc] || ['แปลนพื้นและงานระบบ', 'A-01']), '1:' + N + ' @A3'), nx = PW - 22, ny = PH - 22; P.push({ t: 'circle', l: 'G-SYMB', x: nx, y: ny, r: 7 }, { t: 'poly', l: 'G-SYMB', p: [[nx, ny + 7], [nx - 2.4, ny - 4], [nx, ny - 1.5], [nx + 2.4, ny - 4]] }, { t: 'text', l: 'G-SYMB', s: 'N', x: nx, y: ny + 8.2, h: 3, a: 1 }, { t: 'text', l: 'G-SYMB', s: 'ทิศสมมติ', x: nx, y: ny - 11, h: 2, a: 1 });
    let y = PH - 16; const tx = (s, h = 2.1, dx = 0) => { P.push({ t: 'text', l: 'A-TEXT', s, x: f.x + 2 + dx, y, h, a: 0 }); y -= h * 1.75; }; tx('สัญลักษณ์', 3);
    const room = Math.max(4, Math.floor((y - f.y - 28) / 3.7)); legend.slice(0, room).forEach(([kk, n], j) => tx(`${j + 1}. ${fitT(LIB.items[kk].name, y > PH - 38 ? 25 : 40)} × ${n}`)); if (legend.length > room) tx(`และอีก ${legend.length - room} รายการ ดูตาราง BOQ`);
    y = Math.min(y - 1, f.y + 21); tx('หมายเหตุ', 3); ['1. ขนาดเป็นมิลลิเมตร ระดับเป็นเมตร', '2. ต้องวัดหน้างานยืนยันก่อนสั่งผลิตหรือติดตั้ง', '3. แนวท่อต้องตรวจจุดชนกับโครงสร้างจริง'].forEach(s => tx(s));
    unlap(P); return { P, N, ox, oy, name: (DISC[dc] || [0, 'A-01'])[1] + (o2.fs || ''), ttl: o2.fn ? (DISC[dc] || ['แปลนพื้นและงานระบบ'])[0] + o2.fn : undefined };
  }

  // ================= ส่งออก PDF =================
  const FONT = '"Noto Sans Thai","Schibsted Grotesk",Tahoma,sans-serif';
  function paint(P, dpi = 200) {
    const s = dpi / 25.4, c = document.createElement('canvas'); c.width = PW * s; c.height = PH * s; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.lineJoin = x.lineCap = 'round'; const Y = y => (PH - y) * s;
    for (const o of P) { const [, col, lw] = LAY[o.l] || LAY['A-TEXT']; x.strokeStyle = x.fillStyle = col; x.lineWidth = Math.max(1, lw * s * (o.w ? 1.4 : 1)); x.setLineDash(o.l === 'G-GRID' && o.t === 'line' ? [6 * s, 1.2 * s, 1 * s, 1.2 * s] : o.l === 'SN-WASTE' ? [3 * s, 1.2 * s] : []);
      if (o.t === 'line' || o.t === 'poly') { x.beginPath(); o.p.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * s, Y(p[1]))); if (o.t === 'poly') { x.closePath(); if (o.fill) x.fill(); if (o.l === 'A-WALL') { x.fillStyle = '#c9ced1'; x.fill(); } } x.stroke(); }
      else if (o.t === 'circle') { x.beginPath(); x.arc(o.x * s, Y(o.y), o.r * s, 0, 7); if (o.l === 'G-GRID') { x.fillStyle = '#fff'; x.fill(); } x.stroke(); }
      else if (o.t === 'text') { x.save(); x.translate(o.x * s, Y(o.y)); x.rotate(-(o.rot || 0) * Math.PI / 180); x.font = `${o.h > 3.5 ? 700 : 500} ${o.h * 1.35 * s}px ${FONT}`; x.textAlign = o.a ? 'center' : 'left'; if (o.c) x.fillStyle = o.c; if (o.a === 2) x.textAlign = 'right'; if (o.a === 1 && !o.c) { x.lineWidth = .5 * s; x.strokeStyle = 'rgba(255,255,255,.85)'; x.setLineDash([]); x.strokeText(o.s, 0, 0); } x.fillText(o.s, 0, 0); x.restore(); }
      else if (o.t === 'rect') { x.fillStyle = o.c; x.globalAlpha = o.o ?? 1; x.fillRect(o.x * s, Y(o.y + o.h), o.w * s, o.h * s); x.globalAlpha = 1; }
      else if (o.t === 'img') x.drawImage(o.im, o.x * s, Y(o.y + o.h), o.w * s, o.h * s); }
    return c;
  }
  function pdfBytes(pages, size = [PW, PH]) { // ภาพ JPEG เต็มหน้า ค่าเริ่มต้น A3 แนวนอน
    const E = new TextEncoder(), out = [], off = []; let n = 0; const w = d => { const b = typeof d === 'string' ? E.encode(d) : d; out.push(b); n += b.length; }, obj = (i, f) => { off[i] = n; w(i + ' 0 obj\n'); f(); w('\nendobj\n'); };
    w('%PDF-1.4\n%\u00e2\u00e3\n'); const pt = v => (v * 72 / 25.4).toFixed(2), W = pt(size[0]), H = pt(size[1]), k = pages.length;
    obj(1, () => w('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => w(`<</Type/Pages/Count ${k}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
    pages.forEach((p, i) => { const a = 3 + i * 3, c = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`; obj(a, () => w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`)); obj(a + 1, () => w(`<</Length ${c.length}>>stream\n${c}\nendstream`)); obj(a + 2, () => { w(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.d.length}>>stream\n`); w(p.d); w('\nendstream'); }); });
    const x = n, t = 3 + k * 3; w(`xref\n0 ${t}\n0000000000 65535 f \n`); for (let i = 1; i < t; i++) w(String(off[i]).padStart(10, '0') + ' 00000 n \n'); w(`trailer<</Size ${t}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(out, { type: 'application/pdf' });
  }
  const jpg = c => new Promise(ok => c.toBlob(async b => ok({ w: c.width, h: c.height, d: new Uint8Array(await b.arrayBuffer()) }), 'image/jpeg', .9));
  const sheets = (img, o) => window.BPDF.sheets(img, o);
  // ================= ส่งออก DWG =================
  async function toDwg(kind) { // '2d' = แปลน A3, '3d' = ผิว 3 มิติ
    const A = await import('./vendor/acad.js' + V), doc = new A.CadDocument(); doc.header.version = A.ACadVersion.AC1027; doc.header.insUnits = A.UnitsType.Millimeters;
    const st = new A.TextStyle('THAI'); st.filename = 'tahoma.ttf'; doc.textStyles.add(st); const Ls = {};
    const lay = n => { if (Ls[n]) return Ls[n]; const l = new A.Layer(); l.name = n; l.color = new A.Color((LAY[n] || [7])[0]); doc.layers.add(l); return Ls[n] = l; }, add = (e, l) => { e.layer = lay(l); doc.modelSpace.entities.add(e); };
    const X = (x, y, z = 0) => new A.XYZ(x, y, z);
    if (kind === '3d') { for (const { it, parts } of BE.solids()) { const l = it.type === 'wall' ? 'A-WALL' : it.type === 'mep' ? sysLay[it.sys] || 'M-PIPE' : it.type === 'eq' ? eqLay(it.k) : '3D-MASS';
        for (const p of parts) for (const f of p.faces) { const m = f.map(v => X(v[0] * 1000, v[1] * 1000, v[2] * 1000)); for (let i = 1; i < m.length - 1; i += 2) { const e = new A.Face3D(); e.firstCorner = m[0]; e.secondCorner = m[i]; e.thirdCorner = m[i + 1]; e.fourthCorner = m[Math.min(i + 2, m.length - 1)]; if (m.length > 4) e.flags = 0; add(e, l); } } } }
    else { const all = await sheets(false), N = all[0].N, ox = all[0].ox, oy = all[0].oy; for (let si = 0; si < all.length; si++) { const P = all[si].P, q = p => [(p[0] - ox + si * (PW + 30)) * N, (p[1] - oy) * N];
      for (const o of P) { if (o.t === 'line' || o.t === 'poly') { if (o.p.length === 2 && o.t === 'line') { const e = new A.Line(); e.startPoint = X(...q(o.p[0])); e.endPoint = X(...q(o.p[1])); add(e, o.l); } else { const e = new A.LwPolyline(o.p.map(p => new A.XY(...q(p)))); e.isClosed = o.t === 'poly'; add(e, o.l); } }
        else if (o.t === 'circle') { const e = new A.Circle(); e.center = X(...q([o.x, o.y])); e.radius = o.r * N; add(e, o.l); }
        else if (o.t === 'text' && o.s) { const e = new A.TextEntity(o.s), p = X(...q([o.x, o.y])); e.height = o.h * N; e.style = st; e.insertPoint = p; e.rotation = (o.rot || 0) * Math.PI / 180; if (o.a) { e.horizontalAlignment = A.TextHorizontalAlignment.Center; e.alignmentPoint = p; } add(e, o.l); } } } }
    return new Blob([A.DwgWriter.writeToBuffer(doc)], { type: 'image/vnd.dwg' });
  }

  // ================= ส่งออก SKP (SketchUp 2021 ขึ้นไป) =================
  async function toSkp() {
    const K = await import('./vendor/openskp.js' + V), b = K.createVff(), mats = {}, tags = {}, S = BE.get();
    const mat = (c, a) => mats[c + '_' + a] ??= b.addMaterial(`M-${c.toString(16).padStart(6, '0')}${a < 1 ? '-' + Math.round(a * 100) : ''}`, [c >> 16, c >> 8 & 255, c & 255], a), tag = n => tags[n] ??= b.addLayer(n);
    for (const { it, parts } of BE.solids()) {
      const nm = it.type === 'wall' ? ['ผนัง ' + LIB.walls[it.mat].name, 'A-ผนัง'] : it.type === 'room' ? ['พื้น ' + (it.name || ''), 'A-พื้นห้อง'] : it.type === 'eq' ? [it.label || LIB.items[it.k].name, 'EQ-' + (LIB.cats.find(c => c[0] === LIB.items[it.k].cat) || ['', 'อื่นๆ'])[1]] : [`${LIB.systems[it.sys].name} ${it.size || LIB.systems[it.sys].size} มม.`, 'MEP-' + LIB.systems[it.sys].name];
      b.addGroup(`${nm[0]} (${it.id})`, g => { for (const p of parts) for (const f of p.faces) { const pts = f.map(v => [v[0] * IN, v[1] * IN, v[2] * IN]); g.addFace(pts, { material: mat(p.color, r2(p.alpha)), autoTriangulate: true, ...(p.curved && f.length === 4 ? { softEdges: true, smoothEdges: true } : {}) }); } }, { layer: tag(nm[1]) });
    }
    const { L, W, H } = S.site, m = Math.max(L, W); b.setCamera([(L / 2 + m * .8) * IN, (W / 2 - m * 1.0) * IN, (H + m * .7) * IN], [L / 2 * IN, W / 2 * IN, H / 3 * IN], { perspective: true, fov: 35 });
    return new Blob([b.toBytes()], { type: 'application/vnd.sketchup.skp' });
  }

  // ---------- เก็บแบบอ้างอิง ----------
  const b64 = u => { const a = new Uint8Array(u.buffer, u.byteOffset, u.byteLength); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); }, ub = (s, T) => { const r = atob(s), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return new T(a.buffer); };
  const pack = d => d && { ...d, segs: d.segs && b64(d.segs), sl: d.sl && b64(d.sl), prims: d.prims && d.prims.map(p => ({ ...p, pos: b64(p.pos), idx: b64(p.idx) })) }, unpack = d => d && { ...d, segs: d.segs && ub(d.segs, Float32Array), sl: d.sl && ub(d.sl, Uint16Array), prims: d.prims && d.prims.map(p => ({ ...p, pos: ub(p.pos, Float32Array), idx: ub(p.idx, Uint32Array) })) };
  const idb = f => new Promise((ok, no) => { const r = indexedDB.open('build', 1); r.onupgradeneeded = () => r.result.createObjectStore('ref'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('ref', 'readwrite'), q = f(t.objectStore('ref')); t.oncomplete = () => { ok(q && q.result); r.result.close(); }; t.onerror = () => no(t.error); }; });

  function walls() { const S = BE.get(), m = S.ref, d = BE.refData(); if (!m || !d) return { list: [], total: 0 }; const k = m.scale || 1;
    if (d.prims) { // ลองตัดหลายระดับแล้วใช้ระดับที่ได้ความยาวผนังมากที่สุด
      let best = { list: [], total: 0 }, bl = 0, pr = d.prims.filter(p => p.l === undefined || !(m.off || []).includes(p.l)), y0 = 0, T = d.tall || 3, au = '', WH = S.site.H; const wl = pr.filter(p => p.l !== undefined && /wall|partition|isowall|ผนัง|กำแพง/i.test(d.layers[p.l].name)); if (wl.length) { pr = wl; au = [...new Set(wl.map(p => d.layers[p.l].name))].join(', '); y0 = 1e9; T = -1e9; for (const p of wl) for (let i = 1; i < p.pos.length; i += 3) { y0 = Math.min(y0, p.pos[i]); T = Math.max(T, p.pos[i]); } T -= y0; WH = Math.round(T * k * 100) / 100; } for (let i = 1; i < 10; i++) { const r = detectWalls(slice(pr, y0 + T * i / 10 + .013), null, new Set(), k, WH), l = r.list.reduce((s, w) => s + (w.type === 'wall' ? Math.hypot(w.x2 - w.x1, w.y2 - w.y1) : 0), 0); if (l > bl * 1.05) { bl = l; best = r; } } if (au) best.auto = au; return best; }
    let sg = d.segs, sl = d.sl; const c = m.crop; if (c) { const a = [], b = []; for (let i = 0; i < sl.length; i++) { const x = (sg[i * 4] + sg[i * 4 + 2]) / 2 * k + (m.x || 0), y = (sg[i * 4 + 1] + sg[i * 4 + 3]) / 2 * k + (m.y || 0); if (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3]) { a.push(sg[i * 4], sg[i * 4 + 1], sg[i * 4 + 2], sg[i * 4 + 3]); b.push(sl[i]); } } sg = a; sl = b; }
    let off = m.off, auto = ''; if (!off && d.layers.length > 1) { const w = d.layers.map((l, i) => [l.name, i]).filter(([n, i]) => /wall|partition|isowall|ผนัง|กำแพง/i.test(n) && d.sl.includes(i)); if (w.length) { off = d.layers.map((_, i) => i).filter(i => !w.some(q => q[1] === i)); auto = w.map(q => q[0]).slice(0, 4).join(', '); } }
    return { ...detectWalls(sg, sl, new Set(off || []), k, S.site.H), auto }; }
  window.BIO = { layOf: it => it.type === 'wall' ? 'A-WALL' : it.type === 'mep' ? sysLay[it.sys] || 'M-PIPE' : it.type === 'eq' ? eqLay(it.k) : 'A-FLOR', LAY, PW, PH, DISC, discs, mm, wrap, fitT, jpg, pdfBytes, loadLogo, FONT, uid: () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)), frame, sheets, readPdf, readCad, readSkp, walls, detectWalls, plan, paint, toPdf: o => window.BPDF.toPdf(o), toDwg, toSkp, pack, unpack, idb };
})();
