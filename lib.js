// ECO NOVA Build — คลังอุปกรณ์ (ขนาดเป็นเมตร, z = ระดับติดตั้งจากพื้นถึงใต้ตัวอุปกรณ์)
// load: kW ไฟฟ้า, btu: ความเย็น, fu: fixture unit ประปา, cfm: ลม — ค่าทั่วไปสำหรับประมาณการ ต้องตรวจกับสเปกจริง
window.BLIB = {
  cats: [
    ['str', 'โครงสร้าง'],    ['san', 'สุขภัณฑ์'], ['app', 'เครื่องใช้ไฟฟ้า'], ['ele', 'อุปกรณ์ไฟฟ้า'], ['ex', 'ไฟฟ้ากันระเบิด'],
    ['hvac', 'ปรับอากาศ/ระบายอากาศ'], ['clean', 'คลีนรูม'], ['util', 'Utility/เครื่องจักร'], ['fire', 'ดับเพลิง/ความปลอดภัย'],
    ['fac', 'โรงงาน/คลังสินค้า'], ['furn', 'เฟอร์นิเจอร์']
  ],
  items: {
    // โครงสร้าง (ขนาดเป็นค่าเริ่มต้นเพื่อวางผัง วิศวกรโครงสร้างต้องคำนวณ)
    rccol:   { cat: 'str', name: 'เสา ค.ส.ล.', w: .3, d: .3, h: 3, z: 0, c: 0xa8a29e, vol: 1 },
    stcol:   { cat: 'str', name: 'เสาเหล็ก H', w: .25, d: .25, h: 6, z: 0, c: 0x64748b },
    beam:    { cat: 'str', name: 'คาน', w: 4, d: .2, h: .4, z: 2.6, c: 0xa8a29e, vol: 1 },
    foot:    { cat: 'str', name: 'ฐานราก', w: 1.2, d: 1.2, h: .4, z: -1.5, c: 0x8b8580, vol: 1 },
    pad:     { cat: 'str', name: 'แท่นเครื่องคอนกรีต', w: 2, d: 1.5, h: .1, z: 0, c: 0xb8b2ac, vol: 1 },
    // สุขภัณฑ์
    wc:      { cat: 'san', name: 'ชักโครก', w: .38, d: .68, h: .78, z: 0, c: 0xf5f5f5, fu: 4, shape: 'wc' },
    urinal:  { cat: 'san', name: 'โถปัสสาวะชาย', w: .36, d: .32, h: .62, z: .55, c: 0xf5f5f5, fu: 2 },
    basin:   { cat: 'san', name: 'อ่างล้างหน้า', w: .55, d: .45, h: .18, z: .68, c: 0xf5f5f5, fu: 1 },
    sink:    { cat: 'san', name: 'อ่างล้างจาน', w: 1.0, d: .55, h: .85, z: 0, c: 0xc9ced3, fu: 2 },
    shower:  { cat: 'san', name: 'ฝักบัว/พื้นที่อาบน้ำ', w: .9, d: .9, h: .05, z: 0, c: 0xbfe3f2, fu: 2 },
    tub:     { cat: 'san', name: 'อ่างอาบน้ำ', w: 1.6, d: .75, h: .55, z: 0, c: 0xf5f5f5, fu: 2 },
    fd:      { cat: 'san', name: 'ท่อระบายพื้น (FD)', w: .15, d: .15, h: .01, z: 0, c: 0x6b7280 },
    eyewash: { cat: 'san', name: 'ฝักบัวฉุกเฉิน/ล้างตา', w: .6, d: .6, h: 2.3, z: 0, c: 0x22c55e, fu: 2 },
    // เครื่องใช้ไฟฟ้า
    fridge:  { cat: 'app', name: 'ตู้เย็น', w: .7, d: .7, h: 1.8, z: 0, c: 0xe5e7eb, load: .2 },
    washer:  { cat: 'app', name: 'เครื่องซักผ้า', w: .6, d: .6, h: .85, z: 0, c: 0xf3f4f6, load: 2, fu: 2 },
    heater:  { cat: 'app', name: 'เครื่องทำน้ำอุ่น', w: .35, d: .12, h: .5, z: 1.4, c: 0xffffff, load: 4.5 },
    tv:      { cat: 'app', name: 'ทีวี', w: 1.2, d: .08, h: .7, z: 1.0, c: 0x111827, load: .15 },
    stove:   { cat: 'app', name: 'เตาไฟฟ้า', w: .6, d: .6, h: .9, z: 0, c: 0x374151, load: 3.5 },
    micro:   { cat: 'app', name: 'ไมโครเวฟ', w: .5, d: .4, h: .3, z: .9, c: 0x9ca3af, load: 1.2 },
    // อุปกรณ์ไฟฟ้า
    mdb:     { cat: 'ele', name: 'ตู้ MDB', w: 1.6, d: .6, h: 2.1, z: 0, c: 0x6b7280, panel: 1 },
    db:      { cat: 'ele', name: 'ตู้ DB/Load center', w: .5, d: .2, h: .7, z: 1.2, c: 0x9ca3af, panel: 1 },
    outlet:  { cat: 'ele', name: 'เต้ารับคู่', w: .12, d: .05, h: .12, z: .3, c: 0xffffff, load: .18 },
    switch:  { cat: 'ele', name: 'สวิตช์', w: .08, d: .04, h: .12, z: 1.2, c: 0xffffff },
    panel:   { cat: 'ele', name: 'โคม LED Panel 60×60', w: .6, d: .6, h: .05, z: 2.7, c: 0xfffbea, load: .04, lm: 4000, ceil: 1 },
    tbar:    { cat: 'ele', name: 'โคม LED กันน้ำ 2×18W', w: 1.25, d: .12, h: .1, z: 3.0, c: 0xfffbea, load: .036, lm: 3600, ceil: 1 },
    hibay:   { cat: 'ele', name: 'โคมไฮเบย์ LED 150W', w: .45, d: .45, h: .3, z: 8.0, c: 0xd1d5db, load: .15, lm: 19500, ceil: 1 },
    dl:      { cat: 'ele', name: 'ดาวน์ไลท์ LED 12W', w: .15, d: .15, h: .06, z: 2.55, c: 0xfffbea, load: .012, lm: 1100, ceil: 1 },
    flood:   { cat: 'ele', name: 'โคมฟลัดไลท์ LED 100W', w: .3, d: .1, h: .25, z: 4.0, c: 0x374151, load: .1, lm: 10000 },
    jbox:    { cat: 'ele', name: 'กล่องพักสาย (JB)', w: .1, d: .1, h: .06, z: 3.0, c: 0x9ca3af },
    emlight: { cat: 'ele', name: 'ไฟฉุกเฉิน', w: .35, d: .12, h: .12, z: 2.5, c: 0xf8fafc, load: .02 },
    exit:    { cat: 'ele', name: 'ป้ายทางออก', w: .35, d: .05, h: .2, z: 2.3, c: 0x16a34a, load: .01 },
    ev:      { cat: 'ele', name: 'EV Charger', w: .3, d: .15, h: .45, z: 1.0, c: 0x0ea5e9, load: 7.4 },
    // ไฟฟ้ากันระเบิด
    exdb:    { cat: 'ex', name: 'ตู้ไฟกันระเบิด (Ex d)', w: .6, d: .3, h: .8, z: 1.0, c: 0x6b7280, panel: 1 },
    exlight: { cat: 'ex', name: 'โคมกันระเบิด (Well glass)', w: .35, d: .35, h: .35, z: 4.0, c: 0x9ca3af, load: .06, lm: 7200, ceil: 1 },
    exsw:    { cat: 'ex', name: 'สวิตช์กันระเบิด', w: .12, d: .1, h: .18, z: 1.2, c: 0x9ca3af },
    exjb:    { cat: 'ex', name: 'กล่องพักสายกันระเบิด', w: .15, d: .12, h: .1, z: 3.0, c: 0x9ca3af },
    exout:   { cat: 'ex', name: 'เต้ารับกันระเบิด', w: .18, d: .15, h: .25, z: 1.2, c: 0x9ca3af, load: .5 },
    exac:    { cat: 'ex', name: 'แอร์กันระเบิด (Wall)', w: 1.1, d: .3, h: .35, z: 2.4, c: 0xf5f5f5, btu: 24000, load: 2.4 },
    // รุ่นจริง Alloy (ขนาด กำลังไฟ และมาตรฐานจากแค็ตตาล็อก/ใบรับรอง · beam = มุมลำแสงเต็ม 50%)
    al_dfdr120: { cat: 'ex', name: 'โคมไฮเบย์กันระเบิด ALLOY DFDR2-120A-N2 (เลนส์ 90°)', w: .401, d: .338, h: .389, z: 4.6, c: 0xb8b799, load: .1208, lm: 13727, beam: 90, ceil: 1, spec: 'Ex db eb IIC T5 (Ta 40°C) / T4 (Ta 60°C) Gb · Zone 1, 2, 21, 22 · IP66 · 5700K · 23 กก. · ใช้เคเบิลแกลนด์ Ex d' },
    al_dfp218: { cat: 'ex', name: 'โคมหลอดกันระเบิด ALLOY DFP-218LED-S-N2C', w: 1.365, d: .138, h: .17, z: 3, c: 0xb8b799, load: .036, lm: 3600, ceil: 1, spec: 'Ex db IIC T6 Gb · Zone 1, 2, 21, 22 · IP66 · 9.6 กก. · lm เป็นค่าประมาณ' },
    al_dfp118: { cat: 'ex', name: 'โคมหลอดกันระเบิด ALLOY DFP-118LED-S-N2C', w: 1.365, d: .138, h: .17, z: 3, c: 0xb8b799, load: .018, lm: 1800, ceil: 1, spec: 'Ex db IIC T6 Gb · Zone 1, 2, 21, 22 · IP66 · 9.3 กก. · lm เป็นค่าประมาณ' },
    al_ears218: { cat: 'ex', name: 'โคมกันระเบิด ALLOY EARS 218LED-N2', w: 1.35, d: .25, h: .2, z: 3, c: 0xb8b799, load: .036, lm: 3600, ceil: 1, spec: 'ใบเสนอราคาไม่ระบุ Ex marking ต้องขอใบรับรอง · ขนาด รูปทรง และ lm เป็นค่าประมาณ' },
    al_dmg203: { cat: 'ex', name: 'ไฟฉุกเฉินกันระเบิด ALLOY DMG-203LED-N2', w: .4, d: .25, h: .35, z: 2.5, c: 0xb8b799, load: .006, spec: 'Ex db IIB Gb · Zone 1, 2 · IP66 · ห้ามใช้กับก๊าซกลุ่ม IIC · ขนาดและรูปทรงเป็นค่าประมาณ' },
    al_drcs316: { cat: 'ex', name: 'เต้ารับกันระเบิดพร้อมสวิตช์ ALLOY DRCS 316-N2 16A', w: .18, d: .16, h: .35, z: 1.2, c: 0xb8b799, load: .5, spec: 'Ex db IIB T6/T5 Gb · Zone 1, 2 · IP66 · 220V 16A · ห้ามใช้กับก๊าซกลุ่ม IIC · ขนาดและรูปทรงเป็นค่าประมาณ' },
    // ปรับอากาศ
    ac9:     { cat: 'hvac', name: 'แอร์ติดผนัง 9000', w: .8, d: .25, h: .3, z: 2.2, c: 0xffffff, btu: 9000, load: .8 },
    ac12:    { cat: 'hvac', name: 'แอร์ติดผนัง 12000', w: .85, d: .25, h: .3, z: 2.2, c: 0xffffff, btu: 12000, load: 1.1 },
    ac24:    { cat: 'hvac', name: 'แอร์ติดผนัง 24000', w: 1.1, d: .25, h: .33, z: 2.2, c: 0xffffff, btu: 24000, load: 2.3 },
    acwall:  { cat: 'hvac', name: 'แอร์ติดผนัง 18000', w: 1.0, d: .25, h: .32, z: 2.3, c: 0xffffff, btu: 18000, load: 1.7 },
    accass:  { cat: 'hvac', name: 'แอร์ 4 ทิศทาง 36000', w: .84, d: .84, h: .3, z: 2.7, c: 0xffffff, btu: 36000, load: 3.4, ceil: 1 },
    cdu:     { cat: 'hvac', name: 'คอยล์ร้อน (CDU)', w: .9, d: .35, h: .7, z: 0, c: 0xd1d5db },
    fcu:     { cat: 'hvac', name: 'FCU ซ่อนฝ้า', w: 1.2, d: .6, h: .3, z: 2.9, c: 0xcbd5e1, btu: 24000, load: .3, ceil: 1 },
    ahu:     { cat: 'hvac', name: 'AHU', w: 3.0, d: 1.5, h: 1.8, z: 0, c: 0x94a3b8, btu: 240000, load: 7.5, cfm: 8000 },
    exfan:   { cat: 'hvac', name: 'พัดลมดูดอากาศ', w: .3, d: .3, h: .2, z: 2.7, c: 0xe5e7eb, load: .05, cfm: 150 },
    diff:    { cat: 'hvac', name: 'หัวจ่ายลม 60×60', w: .6, d: .6, h: .05, z: 2.95, c: 0xffffff, cfm: 300, ceil: 1 },
    grille:  { cat: 'hvac', name: 'หน้ากากลมกลับ', w: .6, d: .3, h: .05, z: 2.95, c: 0xe5e7eb, ceil: 1 },
    chiller: { cat: 'hvac', name: 'Chiller', w: 4.0, d: 1.6, h: 2.2, z: 0, c: 0x64748b, btu: 1200000, load: 90 },
    // คลีนรูม
    ffu:     { cat: 'clean', name: 'FFU + HEPA 2×4', w: 1.2, d: .6, h: .3, z: 2.7, c: 0xf1f5f9, load: .12, cfm: 600, ceil: 1 },
    passbox: { cat: 'clean', name: 'Pass Box', w: .7, d: .7, h: .7, z: .9, c: 0xe2e8f0, load: .1 },
    shower2: { cat: 'clean', name: 'Air Shower', w: 1.3, d: 1.0, h: 2.2, z: 0, c: 0xe2e8f0, load: 1.5 },
    lfh:     { cat: 'clean', name: 'Laminar Flow Hood', w: 1.2, d: .8, h: 2.0, z: 0, c: 0xf8fafc, load: .5 },
    rgrille: { cat: 'clean', name: 'Return Air ผนังล่าง', w: .6, d: .1, h: .3, z: .15, c: 0xe2e8f0 },
    // Utility
    pump:    { cat: 'util', name: 'ปั๊มน้ำ', w: .6, d: .4, h: .5, z: 0, c: 0x2563eb, load: 1.5 },
    tank:    { cat: 'util', name: 'ถังเก็บน้ำ 2000 ล.', w: 1.4, d: 1.4, h: 1.7, z: 0, c: 0x60a5fa, shape: 'cyl' },
    comp:    { cat: 'util', name: 'ปั๊มลม (Air Compressor)', w: 1.5, d: .8, h: 1.2, z: 0, c: 0x0f766e, load: 15 },
    dryer:   { cat: 'util', name: 'Air Dryer', w: .8, d: .6, h: 1.0, z: 0, c: 0x14b8a6, load: 1 },
    boiler:  { cat: 'util', name: 'Boiler', w: 2.5, d: 1.5, h: 2.0, z: 0, c: 0xb45309, load: 5 },
    gen:     { cat: 'util', name: 'เครื่องปั่นไฟ', w: 3.0, d: 1.2, h: 1.8, z: 0, c: 0x15803d },
    tr:      { cat: 'util', name: 'หม้อแปลง', w: 1.8, d: 1.2, h: 1.8, z: 0, c: 0x57534e },
    mh:      { cat: 'util', name: 'บ่อพัก/บ่อตรวจ', w: .5, d: .5, h: .5, z: -.5, c: 0x78716c },
    gtrap:   { cat: 'util', name: 'บ่อดักไขมัน', w: .6, d: .4, h: .5, z: -.5, c: 0x78716c },
    meter:   { cat: 'util', name: 'มิเตอร์น้ำ', w: .3, d: .15, h: .2, z: .2, c: 0x2563eb },
    wwt:     { cat: 'util', name: 'ถังบำบัดน้ำเสีย', w: 1.2, d: 1.2, h: 1.5, z: 0, c: 0x84cc16, shape: 'cyl' },
    machine: { cat: 'util', name: 'เครื่องจักร (ทั่วไป)', w: 2.0, d: 1.2, h: 1.8, z: 0, c: 0x475569, load: 11 },
    // ดับเพลิง
    fext:    { cat: 'fire', name: 'ถังดับเพลิง', w: .2, d: .2, h: .55, z: .9, c: 0xdc2626, shape: 'cyl' },
    fhc:     { cat: 'fire', name: 'ตู้สายฉีดน้ำ (FHC)', w: .8, d: .25, h: .9, z: .8, c: 0xdc2626 },
    spr:     { cat: 'fire', name: 'หัวสปริงเกอร์', w: .08, d: .08, h: .08, z: 3.0, c: 0xef4444, ceil: 1 },
    smoke:   { cat: 'fire', name: 'Smoke detector', w: .12, d: .12, h: .05, z: 3.0, c: 0xffffff, ceil: 1 },
    fdoor:   { cat: 'fire', name: 'ประตูทนไฟ (สัญลักษณ์)', w: 1.0, d: .1, h: 2.1, z: 0, c: 0xb91c1c },
    // โรงงาน
    rack:    { cat: 'fac', name: 'ชั้นวาง Selective 2.7 ม.', w: 2.7, d: 1.0, h: 6.0, z: 0, c: 0xe8742c, shape: 'rack' },
    pallet:  { cat: 'fac', name: 'พาเลท', w: 1.2, d: 1.0, h: .15, z: 0, c: 0xd9c49a },
    forklift:{ cat: 'fac', name: 'รถโฟล์คลิฟต์', w: 1.2, d: 2.4, h: 2.2, z: 0, c: 0xf59e0b },
    conveyor:{ cat: 'fac', name: 'สายพาน 3 ม.', w: 3.0, d: .6, h: .8, z: 0, c: 0x6b7280 },
    dock:    { cat: 'fac', name: 'Dock leveller', w: 2.2, d: 3.0, h: .1, z: 0, c: 0x374151 },
    bench:   { cat: 'fac', name: 'โต๊ะปฏิบัติงาน', w: 1.8, d: .75, h: .85, z: 0, c: 0xa8a29e },
    // เฟอร์นิเจอร์
    bed:     { cat: 'furn', name: 'เตียง 5 ฟุต', w: 1.55, d: 2.0, h: .5, z: 0, c: 0xe7e5e4 },
    sofa:    { cat: 'furn', name: 'โซฟา', w: 2.0, d: .9, h: .8, z: 0, c: 0x78716c },
    table:   { cat: 'furn', name: 'โต๊ะประชุม', w: 2.4, d: 1.2, h: .75, z: 0, c: 0x92400e },
    desk:    { cat: 'furn', name: 'โต๊ะทำงาน', w: 1.4, d: .7, h: .75, z: 0, c: 0xa16207 },
    cabinet: { cat: 'furn', name: 'ตู้เก็บของ', w: .9, d: .45, h: 1.8, z: 0, c: 0x9ca3af },
    locker:  { cat: 'furn', name: 'ล็อกเกอร์', w: .9, d: .5, h: 1.8, z: 0, c: 0x64748b }
  },
  // ระบบท่อ/ราง: สี, รูปทรง (round/rect), ขนาดเริ่มต้น (มม.), ระดับเริ่มต้น (ม.)
  systems: {
    cw:   { name: 'ประปา น้ำดี', c: 0x2563eb, shape: 'round', size: 25, z: 2.8, grp: 'ประปา' },
    hw:   { name: 'ประปา น้ำร้อน', c: 0xdc2626, shape: 'round', size: 20, z: 2.8, grp: 'ประปา' },
    san:  { name: 'ท่อโสโครก/น้ำทิ้ง', c: 0x854d0e, shape: 'round', size: 100, z: -0.3, grp: 'สุขาภิบาล', slope: 1 },
    vent: { name: 'ท่ออากาศ (Vent)', c: 0xa3e635, shape: 'round', size: 50, z: 2.9, grp: 'สุขาภิบาล' },
    rain: { name: 'ท่อน้ำฝน', c: 0x1e3a8a, shape: 'round', size: 100, z: 3.2, grp: 'สุขาภิบาล' },
    pw:   { name: 'Power conduit', c: 0xef4444, shape: 'round', size: 25, z: 3.0, grp: 'ไฟฟ้า' },
    tray: { name: 'Cable tray', c: 0x9ca3af, shape: 'tray', size: 300, z: 3.4, grp: 'ไฟฟ้า' },
    data: { name: 'สายสื่อสาร/Data', c: 0x3b82f6, shape: 'round', size: 20, z: 3.0, grp: 'ไฟฟ้า' },
    sa:   { name: 'ท่อลม Supply', c: 0x22c55e, shape: 'rect', size: 400, z: 3.3, grp: 'ปรับอากาศ' },
    ra:   { name: 'ท่อลม Return', c: 0xf97316, shape: 'rect', size: 400, z: 3.3, grp: 'ปรับอากาศ' },
    ea:   { name: 'ท่อลม Exhaust', c: 0xa855f7, shape: 'rect', size: 300, z: 3.3, grp: 'ปรับอากาศ' },
    ref:  { name: 'ท่อน้ำยาแอร์', c: 0xb87333, shape: 'round', size: 16, z: 2.9, grp: 'ปรับอากาศ' },
    chw:  { name: 'ท่อน้ำเย็น (CHW)', c: 0x0891b2, shape: 'round', size: 80, z: 3.6, grp: 'ปรับอากาศ' },
    air:  { name: 'ลมอัด (CDA)', c: 0x14b8a6, shape: 'round', size: 25, z: 3.2, grp: 'Utility' },
    gas:  { name: 'ท่อแก๊ส', c: 0xeab308, shape: 'round', size: 25, z: 3.2, grp: 'Utility' },
    steam:{ name: 'ท่อไอน้ำ', c: 0xf43f5e, shape: 'round', size: 50, z: 3.6, grp: 'Utility' },
    fp:   { name: 'ดับเพลิง/สปริงเกอร์', c: 0xb91c1c, shape: 'round', size: 65, z: 3.5, grp: 'ดับเพลิง' }
  },
  walls: {
    brick: { name: 'ผนังก่ออิฐ', t: .15, c: 0xd6d3d1 },
    gypsum:{ name: 'ผนังเบา', t: .1, c: 0xf5f5f4 },
    iso50: { name: 'Isowall/PIR 50 มม.', t: .05, c: 0xf1f5f9 },
    iso100:{ name: 'Isowall/PIR 100 มม.', t: .1, c: 0xf1f5f9 },
    conc:  { name: 'ผนังคอนกรีต', t: .2, c: 0xa8a29e },
    glass: { name: 'กระจก', t: .012, c: 0x93c5fd, a: .35 },
    metal: { name: 'แผ่นเมทัลชีท', t: .05, c: 0xcbd5e1 }
  },
  rooms: {
    gen:   { name: 'ทั่วไป', btu: 750, lux: 200, c: 0xe5e7eb },
    office:{ name: 'สำนักงาน', btu: 900, lux: 300, c: 0xdbeafe },
    bed:   { name: 'ห้องนอน', btu: 800, lux: 150, c: 0xede9fe },
    living:{ name: 'ห้องนั่งเล่น', btu: 900, lux: 150, c: 0xfef3c7 },
    toilet:{ name: 'ห้องน้ำ', btu: 0, lux: 100, c: 0xcffafe },
    kitchen:{ name: 'ครัว', btu: 900, lux: 300, c: 0xffedd5 },
    store: { name: 'คลัง/โกดัง', btu: 0, lux: 200, c: 0xfde68a },
    prod:  { name: 'ไลน์ผลิต', btu: 1000, lux: 300, c: 0xfecaca },
    clean7:{ name: 'คลีนรูม ISO 7', btu: 1300, lux: 500, c: 0xccfbf1, ach: 60 },
    clean8:{ name: 'คลีนรูม ISO 8', btu: 1100, lux: 500, c: 0xd1fae5, ach: 20 },
    cold:  { name: 'ห้องเย็น', btu: 0, lux: 200, c: 0xbae6fd },
    dg:    { name: 'สารอันตราย (DG)', btu: 900, lux: 200, c: 0xffd6e0 },
    mech:  { name: 'ห้องเครื่อง', btu: 0, lux: 200, c: 0xe2e8f0 }
  }
};
// ---------- รูปทรงห้อง: poly เป็นสัดส่วน 0–1 ของกรอบ x,y,w,d (ไม่มี poly = สี่เหลี่ยม) ----------
(function () {
  const PI = Math.PI, arc = (cx, cy, r, a0, a1, n) => [...Array(n + 1)].map((_, i) => { const a = (a0 + (a1 - a0) * i / n) * PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const U = (...p) => (w, d) => p.map(q => [q[0] * w, q[1] * d]), seg = l => Math.max(12, Math.min(48, Math.round(l / 1.3 / 4) * 4));
  const G = {
    shapes: {
      rect: { name: 'สี่เหลี่ยม', f: U([0, 0], [1, 0], [1, 1], [0, 1]) },
      circle: { name: 'วงกลม', ar: 1, f: (w, d) => { const n = seg(PI * w); return [...Array(n)].map((_, i) => { const a = i / n * 2 * PI; return [w / 2 + w / 2 * Math.cos(a), d / 2 + d / 2 * Math.sin(a)]; }); } },
      oval: { name: 'วงรี', f: (w, d) => { const n = seg(PI * (w + d) / 2); return [...Array(n)].map((_, i) => { const a = i / n * 2 * PI; return [w / 2 + w / 2 * Math.cos(a), d / 2 + d / 2 * Math.sin(a)]; }); } },
      half: { name: 'ครึ่งวงกลม', ar: .5, f: (w, d) => arc(w / 2, 0, w / 2, 0, 180, Math.round(seg(PI * w) / 2)).map(p => [p[0], Math.max(0, p[1]) * d / (w / 2)]) },
      tri: { name: 'สามเหลี่ยม', ar: .866, f: U([0, 0], [1, 0], [.5, 1]) },
      pent: { name: 'ห้าเหลี่ยม', ar: .951, f: U([.191, 0], [.809, 0], [1, .618], [.5, 1], [0, .618]) },
      hex: { name: 'หกเหลี่ยม', ar: .866, f: U([.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]) },
      oct: { name: 'แปดเหลี่ยม', ar: 1, f: U([.293, 0], [.707, 0], [1, .293], [1, .707], [.707, 1], [.293, 1], [0, .707], [0, .293]) },
      L: { name: 'ตัว L', f: U([0, 0], [1, 0], [1, .5], [.5, .5], [.5, 1], [0, 1]) },
      T: { name: 'ตัว T', f: U([.3, 0], [.7, 0], [.7, .55], [1, .55], [1, 1], [0, 1], [0, .55], [.3, .55]) },
      U: { name: 'ตัว U', f: U([0, 0], [1, 0], [1, 1], [.7, 1], [.7, .4], [.3, .4], [.3, 1], [0, 1]) },
      trap: { name: 'คางหมู', f: U([0, 0], [1, 0], [.8, 1], [.2, 1]) },
      cham: { name: 'ตัดมุม', f: (w, d) => { const c = Math.min(w, d) * .22; return [[c, 0], [w - c, 0], [w, c], [w, d - c], [w - c, d], [c, d], [0, d - c], [0, c]]; } },
      round: { name: 'มุมโค้ง', f: (w, d) => { const r = Math.min(w, d) * .25; return [...arc(w - r, r, r, -90, 0, 4), ...arc(w - r, d - r, r, 0, 90, 4), ...arc(r, d - r, r, 90, 180, 4), ...arc(r, r, r, 180, 270, 4)]; } },
      free: { name: 'วาดเอง' }
    },
    pts: r => r.poly ? r.poly.map(p => [r.x + p[0] * r.w, r.y + p[1] * r.d]) : [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]],
    sarea: P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2,
    area: r => !r.poly ? r.w * r.d : r.shape === 'circle' || r.shape === 'oval' ? PI / 4 * r.w * r.d : Math.abs(G.sarea(G.pts(r))),
    per: r => { if (!r.poly) return 2 * (r.w + r.d); const P = G.pts(r); return P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0); },
    dist: (P, x, y) => { let m = 1e9; P.forEach((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)); }); return m; },
    in(r, x, y, tol = 0) { if (x < r.x - tol || x > r.x + r.w + tol || y < r.y - tol || y > r.y + r.d + tol) return false; if (!r.poly) return true; const P = G.pts(r); let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c || tol > 0 && G.dist(P, x, y) <= tol; },
    // จุดกลางที่อยู่ในห้องแน่นอน (ใช้วางป้ายชื่อ)
    mid(r) { const c = [r.x + r.w / 2, r.y + r.d / 2]; if (!r.poly) return c; const P = G.pts(r); if (G.in(r, ...c) && G.dist(P, ...c) > Math.min(r.w, r.d) * .15) return c; let b = c, m = -1; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = r.x + r.w * i / 16, y = r.y + r.d * j / 16; if (!G.in(r, x, y)) continue; const q = G.dist(P, x, y); if (q > m) { m = q; b = [x, y]; } } return b; },
    // ตั้งรูปห้องจากจุดจริง
    set(r, P, shape) { if (G.sarea(P) < 0) P = P.slice().reverse(); const X = P.map(p => p[0]), Y = P.map(p => p[1]), f = v => Math.round(v * 1000) / 1000, k = v => Math.round(v * 1e5) / 1e5; r.x = f(Math.min(...X)); r.y = f(Math.min(...Y)); r.w = f(Math.max(...X) - r.x); r.d = f(Math.max(...Y) - r.y); if (shape === 'rect') { delete r.poly; delete r.shape; } else { r.poly = P.map(p => [k((p[0] - r.x) / r.w), k((p[1] - r.y) / r.d)]); r.shape = shape || 'free'; } return r; },
    cross(P) { const n = P.length, o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = P[i], b = P[(i + 1) % n], c = P[j], d = P[(j + 1) % n]; if (o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9) return true; } return false; }
  };
  window.BLIB.geo = G;
})();
