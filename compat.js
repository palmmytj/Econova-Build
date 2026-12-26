// ECO NOVA Build — ความเข้ากันได้ของงานที่บันทึกไว้: รุ่นไฟล์ แช่ค่าสเปกไว้กับชิ้นงาน และรองรับรายการที่โปรแกรมรุ่นนี้ไม่รู้จัก
// กฎ: ห้ามลบหรือเปลี่ยนชื่อ key ใน LIB.items / rooms / walls / systems ถ้าจำเป็นให้ใส่คู่ เก่า→ใหม่ ใน ALIAS และเพิ่ม VER เมื่อรูปแบบไฟล์เปลี่ยน
// รุ่น 4: หลายชั้น fl {cur,h,name,st:[null|{items,elec,water}],roof,sty} · items = ชั้นที่ cur (z นับจากพื้นชั้นนั้น)
// รุ่น 3: มีลายเส้นปากกา type ink {pts,c,w} (งานที่ไม่มีลายเส้นยังบันทึกเป็นรุ่น 2)
// รุ่น 2: ทุก eq มี w,d,h,z,load,lm,btu,cfm,fu ของตัวเอง · ชั้นอาคารในอนาคตใช้ field lvl (ไม่มี = ชั้น 1)
(function () {
  const LIB = window.BLIB, VER = 4, ALIAS = { items: {}, rooms: {}, walls: {}, systems: {} }, FZ = ['w', 'd', 'h', 'z', 'load', 'lm', 'btu', 'cfm', 'fu'], num = v => typeof v === 'number' && isFinite(v);
  // แช่สเปก: แคตตาล็อกเปลี่ยนภายหลัง งานเดิมต้องไม่เปลี่ยนตาม
  function freeze(S) { for (const i of S.items) if (i.type === 'eq') { const s = LIB.items[i.k]; if (s) for (const f of FZ) if (i[f] === undefined && s[f] !== undefined) i[f] = s[f]; } S.v = S.items.some(i => i.type === 'ink') ? 3 : 2; if (S.fl) { S.fl.st.forEach(f => f && freeze(f)); S.fl.st.forEach(f => f && delete f.v); S.v = 4; } return S; }
  const thaw = i => { for (const f of FZ) delete i[f]; return i; }; // ใช้ตอนเปลี่ยนชนิดอุปกรณ์
  const oldSig = S => { let h = 0; for (const c of JSON.stringify(S.items.filter(i => i.type === 'eq' && (i.load ?? (LIB.items[i.k] || {}).load) && !i.auto).map(i => [i.k, i.x, i.y, i.load, i.qty, i.st === 'demo']))) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
  function migrate(d) {
    if ((d.v || 1) > VER) throw new Error('งานนี้บันทึกจากโปรแกรมรุ่นใหม่กว่า กรุณารีเฟรชหน้า (Ctrl+Shift+R) แล้วเปิดอีกครั้ง');
    const unk = new Set(), ids = new Set(), fresh = (d.v || 1) < 2 && d.elec && d.elec.sig === oldSig(d), al = (g, k) => ALIAS[g][k] || k; let n = 0, bad = 0, dup = 0;
    const need = (g, k, mk) => { if (!Object.prototype.hasOwnProperty.call(LIB[g], k)) { LIB[g][k] = mk(); unk.add(k); } else if (LIB[g][k].unk) unk.add(k); if (LIB[g][k].unk) n++; };
    d.items = (Array.isArray(d.items) ? d.items : []).filter(i => { const ok = i && typeof i === 'object' && ['wall', 'open', 'room', 'eq', 'mep', 'note', 'dim', 'ink'].includes(i.type) && !(i.type === 'ink' && !(Array.isArray(i.pts) && i.pts.length > 1 && i.pts.every(p => Array.isArray(p) && num(p[0]) && num(p[1])) && num(i.w))) && !(i.type === 'mep' && !(Array.isArray(i.pts) && i.pts.length > 1)) && !(i.type === 'wall' && ![i.x1, i.y1, i.x2, i.y2].every(num)) && !(i.type === 'eq' && !(num(i.x) && num(i.y))); if (!ok) { bad++; if (i) (d.dropped = d.dropped || []).push(i); } return ok; });
    for (const i of d.items) {
      if (!i.id || ids.has(i.id)) { let k = 1; while (ids.has('m' + k) || d.items.some(q => q.id === 'm' + k)) k++; i.id = 'm' + k; dup++; } ids.add(i.id);
      if (i.type === 'eq') { i.k = al('items', i.k); need('items', i.k, () => ({ cat: '_unk', name: `ไม่รู้จัก: ${i.k}`, w: i.w || .5, d: i.d || .5, h: i.h || .5, z: i.z || 0, c: 0x9aa3a8, load: i.load || 0, unk: 1 })); }
      if (i.type === 'room') { i.cls = al('rooms', i.cls); need('rooms', i.cls, () => ({ ...LIB.rooms.gen, name: `ไม่รู้จัก: ${i.cls}`, unk: 1 })); }
      if (i.type === 'wall') { i.mat = al('walls', i.mat); need('walls', i.mat, () => ({ ...LIB.walls.gypsum, name: `ไม่รู้จัก: ${i.mat}`, unk: 1 })); }
      if (i.type === 'mep') { i.sys = al('systems', i.sys); need('systems', i.sys, () => ({ ...Object.values(LIB.systems)[0], name: `ไม่รู้จัก: ${i.sys}`, unk: 1 })); }
    }
    let fm = ''; if (d.fl) { const f = d.fl; if (!Array.isArray(f.h) || !Array.isArray(f.st) || f.h.length !== f.st.length || !(f.cur >= 0 && f.cur < f.h.length) || !f.h.every(num) || f.st.some((s, i) => i !== f.cur && !(s && Array.isArray(s.items)))) { (d.dropped = d.dropped || []).push(f); delete d.fl; bad++; } else f.st.forEach((s, i) => { if (i === f.cur) { f.st[i] = null; return; } const q = migrate({ v: 2, items: s.items }); s.items = q.d.items; if (q.msg) fm = q.msg; }); }
    if (d.src && d.src.app === 'airflow' && !d.src.g) { d.src.g = 1; if (d.site && d.site.grid === .5) d.site.grid = .1; } // งานจาก Airflow: สแนปละเอียดขึ้น
    freeze(d); if (fresh && window.BM) d.elec.sig = window.BM.stale(d);
    const m = []; if (unk.size) m.push(`มี ${n} ชิ้นที่โปรแกรมรุ่นนี้ไม่รู้จัก แสดงเป็นกล่องเทาไว้ก่อน ข้อมูลยังอยู่ครบ`); if (bad) m.push(`ข้ามข้อมูลเสีย ${bad} รายการ`); if (fm && !m.length) m.push(fm); return { d, msg: m.join(' · '), dup };
  }
  window.BCOMP = { VER, migrate, freeze, thaw, ALIAS };
})();
