// ECO NOVA Build — โหมดสมจริง: วัสดุ PBR, เงาแดด, แสงท้องฟ้า และเก็บเงานุ่ม/เงาตามซอกเมื่อหยุดหมุน
// คำนวณในเครื่องผู้ใช้ทั้งหมด ไม่มีไฟล์ภาพและไม่เรียกบริการภายนอก
(function () {
  const lin = 'pow(max(X,0.),vec3(2.2))', L = s => lin.replace('X', s);
  // ลายผิวคำนวณจากพิกัดจริงเป็นเมตร จึงได้ขนาดถูกต้องทุกชิ้นโดยไม่ต้องมี UV
  const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.3)*.15+vn(p*8.3+1.7)*.08;}
float ln(float x,float per,float w){float f=fwidth(x);float d=abs(fract(x/per+.5)-.5)*per;return (1.-smoothstep(w,w+f,d))*min(1.,2.*w/max(f,1e-5)+.12)*(1.-smoothstep(per*.25,per*.6,f));}
`;
  const SRF = {
    plaster: 'float m=fbm(q*1.3);sc*=.97+.06*m;sr+=.05*vn(q*40.)-.02;',
    conc: 'float m=fbm(q*.9+3.);float n=fbm(q*7.);sc*=.86+.2*m+.07*n;sr-=.1*m;if(abs(wn.y)<.5){float j=max(ln(q.x,1.2,.004),ln(q.y,2.4,.004));sc*=1.-.32*j;}',
    slab: 'float m=fbm(q*.55+3.);float n=fbm(q*6.);sc*=.88+.17*m+.06*n;sr-=.16*m;float j=max(ln(q.x,4.,.004),ln(q.y,4.,.004));sc*=1.-.3*j;',
    brick: 'float r=floor(q.y/.075);vec2 b=vec2(q.x+mod(r,2.)*.1,q.y);float j=max(ln(b.x,.2,.005),ln(b.y,.075,.005));float id=h21(vec2(floor(b.x/.2+.5),r));sc=mix(vec3(.52,.235,.16)*(.75+.5*id)*(.9+.2*vn(q*60.)),vec3(.62,.6,.56),j);',
    block: 'float r=floor(q.y/.2);vec2 b=vec2(q.x+mod(r,2.)*.2,q.y);float j=max(ln(b.x,.4,.005),ln(b.y,.2,.005));float id=h21(vec2(floor(b.x/.4+.5),r));sc*=(.88+.16*id)*(.92+.16*vn(q*90.));sc*=1.-.35*j;',
    panel: 'if(abs(wn.y)<.5){sc*=1.-.45*ln(q.x,1.,.004);sc*=1.-.035*ln(q.x,.1,.012);}',
    sheet: 'if(abs(wn.y)<.5){float p=fract(q.x/.25);float s=smoothstep(.08,.12,p)-smoothstep(.2,.24,p)-(smoothstep(.36,.4,p)-smoothstep(.48,.52,p));float a=1.-smoothstep(.08,.2,fwidth(q.x));bn+=tu*s*.75*a;sc*=1.-.08*a*step(.24,p)*step(p,.36);}',
    cw: 'float j=max(ln(q.x,1.2,.03),ln(q.y,1.2,.025));sc=mix(sc,vec3(.055,.065,.07),j);diffuseColor.a=mix(diffuseColor.a,1.,j);sr+=.4*j;',
    alu: 'if(abs(wn.y)<.5)sc*=1.-.5*max(ln(q.x,1.2,.006),ln(q.y,1.2,.006));',
    plank: 'float r=floor(q.y/.14);float id=h21(vec2(r,3.));float g=fbm(vec2(q.x*1.6+id*37.,q.y*46.+id*9.));sc*=(.78+.22*id)*(.72+.5*g);sc*=1.-.6*ln(q.y,.14,.003);',
    wood: 'float g=fbm(vec2(q.x*2.2,q.y*52.+fbm(q*2.)*5.));sc*=.76+.44*g;',
    acou: 'vec2 c=fract(q/.05)-.5;float a=1.-smoothstep(.01,.03,fwidth(q.x));sc*=1.-.45*a*(1.-smoothstep(.14,.2,length(c)));sc*=.97+.06*vn(q*200.);',
    tile: 'float j=max(ln(q.x,.6,.0025),ln(q.y,.6,.0025));float id=h21(floor(q/.6+.5));sc*=.965+.05*id+.03*(fbm(q*3.)-.5);sc*=1.-.28*j;sr+=.4*j;',
    epoxy: 'float m=fbm(q*.4);sc*=.98+.04*m;sr+=.06*m;',
    galv: 'float a=1.-smoothstep(.004,.02,fwidth(q.x)+fwidth(q.y));sc=mix(sc,vec3(dot(sc,vec3(.33))),.12);if(a>.01){vec2 g=q*42.,b=floor(g);float d=9.,id=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 c=b+vec2(float(i),float(j));float w=h21(c);float e=length(c+vec2(w,h21(c+7.3))-g);if(e<d){d=e;id=h21(c+3.1);}}sc*=1.+a*(.16*id-.08);sr+=a*(.2*id-.1);}sc*=.97+.05*fbm(q*2.);',
    foil: 'float n=vn(q*16.)+.5*vn(q*41.);sc*=.93+.1*n;sr+=.12*(n-.7);bn+=(vec3(vn(q*19.+3.),vn(q*19.+9.),vn(q*19.+17.))-.5)*.12*(1.-smoothstep(.01,.05,fwidth(q.x)));',
    grass: 'float m=fbm(q*.8),n=vn(q*30.)*(1.-smoothstep(.01,.06,fwidth(q.x)))+.5*smoothstep(.01,.06,fwidth(q.x));sc*=.62+.5*m+.3*n;',
    leaf: 'sc*=.7+.6*vn(vWp.xy*14.+vWp.zz*9.);',
    ground: 'if(gK>.5){float m=fbm(q*.5),n=fbm(q*6.);sc=vec3(.105,.15,.058)*(.7+.45*m+.3*n);}else{float m=fbm(q*.35),n=fbm(q*5.);sc*=.9+.12*m+.06*n;}'
  };
  const METAL = new Set([0x9aa3ab, 0xc3c9ce, 0x8a949c, 0xb4bcc3, 0xa8b0b7, 0x9aa3a9, 0x98a2a9, 0xb6bdc3, 0x93a3ad, 0x8f99a2, 0x7d868e, 0xb7bec4, 0xb4bcc2, 0xb87333, 0xb58b2a, 0xaab4bb, 0xb6bec3, 0x9ca3af, 0xc5cbd0]), WOOD = new Set([0xc08a52, 0xb98a56, 0xcaa26c, 0xa06a3c, 0xc99c66, 0xd9b27e, 0xc89f6a, 0xcd9a63, 0xc7a27a, 0x9c6b3a, 0xa3763f, 0xd4ae7c, 0xcf9a62, 0x7a5a3c, 0x5a4030, 0x7a3b2a]), CONC = new Set([0xb3aea8, 0xb8b2ac, 0xc3beb8, 0x9b958f, 0xa8a29e, 0x9c968f, 0x8b8580, 0xa39e97, 0xd8d3cb, 0x9a948c]), LEAF = new Set([0x4f7d3a, 0x2a7046, 0x3c9560, 0x37895a, 0x2f7d4f, 0x6f9f3a]);
  const WALL = { brick: 'plaster', gypsum: 'plaster', aac: 'plaster', aac10: 'plaster', gypfr: 'plaster', cement: 'conc', conc: 'conc', rc15: 'conc', precast: 'conc', brick2: 'brick', block: 'block', metal: 'sheet', alucom: 'alu', wood: 'plank', acous: 'acou', pvcw: 'panel', curtain: 'cw' };
  const wallSrf = k => /^iso|rockw/.test(k) ? 'panel' : WALL[k] || '';

  function init(o) {
    const { R, scene, U, hemi, sun, mats } = o, RL = { on: false, still: true, busy: false, n: 0, max: 64 }, A = { amb: { value: 1 }, exp: { value: .66 } };
    const dome = new THREE.DirectionalLight(0xe9f1ff, 0); dome.visible = false; scene.add(dome, dome.target, sun.target);
    const C = new THREE.Vector3(), dirS = new THREE.Vector3(-.52, .74, .43).normalize(); let rad = 20, amb0 = 1, sunI = 2.1, domeI = 1.35, env = null, bgT = null, bgD = null, gnd = null, lastBg = null;
    for (const l of [sun, dome]) { l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = .1; l.shadow.radius = 1.6; }
    R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;

    // ---------- วัสดุ ----------
    function std(p, srf) { const m = new THREE.MeshStandardMaterial(p), d = SRF[srf] || ''; m.userData.srf = srf;
      m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uAmb: A.amb, uExp: A.exp });
        sh.vertexShader = 'varying vec3 vWp;varying vec3 vWn;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;vWn=normalize(mat3(modelMatrix)*normal);');
        sh.fragmentShader = 'varying vec3 vWp;varying vec3 vWn;uniform sampler2D lxT;uniform vec4 lxB;uniform float lxG,uAmb,uExp;\n' + NOISE + sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb=${L('diffuseColor.rgb')};vec3 sc=diffuseColor.rgb,wn=normalize(vWn),bn=vec3(0.);float sr=0.;vec3 tu=abs(wn.y)>.7?vec3(1.,0.,0.):normalize(vec3(wn.z,0.,-wn.x));vec2 q=abs(wn.y)>.7?vec2(vWp.x,-vWp.z):vec2(dot(vWp,tu),vWp.y);{${d}}diffuseColor.rgb=sc;`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+sr,.05,1.);')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(dot(bn,bn)>0.)normal=normalize(normal+(viewMatrix*vec4(bn,0.)).xyz);')
          .replace('vec3 outgoingLight =', 'reflectedLight.indirectDiffuse*=uAmb;reflectedLight.indirectSpecular*=mix(uAmb,1.,lxG>0.?0.:.5);\nvec3 outgoingLight =')
          .replace('#include <tonemapping_fragment>', `if(lxG>0.){vec2 lq=(vec2(vWp.x+wn.x*.22,-vWp.z-wn.z*.22)-lxB.xy)/lxB.zw;float Lx=texture2D(lxT,clamp(lq,0.,1.)).r*1.2;float k=wn.y>.5?1.:wn.y<-.5?.45:.72+.12*wn.x;gl_FragColor.rgb+=sc*vec3(1.,.95,.84)*pow(Lx*k,2.2)*1.9*lxG;}
vec3 hc=gl_FragColor.rgb*uExp;hc=clamp((hc*(2.51*hc+.03))/(hc*(2.43*hc+.59)+.14),0.,1.);gl_FragColor.rgb=pow(hc,vec3(1./2.2));${srf === 'ground' ? 'gl_FragColor.a*=1.-smoothstep(.45,1.,length(vWp.xz-vec2(GX,GZ))/GR);' : ''}`);
        if (srf === 'ground') { sh.uniforms.gC = m.userData.g; sh.uniforms.gK = m.userData.k; sh.fragmentShader = 'uniform vec3 gC;uniform float gK;\n' + sh.fragmentShader.replace('GX,GZ', 'gC.x,gC.y').replace('GR)', 'gC.z)'); } };
      m.customProgramCacheKey = () => 'rl_' + (srf || ''); m.envMapIntensity = p.envMapIntensity || 1; return m; }
    function mat(c, a = 1, srf) { const id = 'r' + c + '_' + a + '_' + (srf || ''); if (mats[id]) return mats[id]; const p = { color: c, transparent: a < 1, opacity: a, depthWrite: a >= .99, roughness: .55, metalness: 0 }, h = {}; new THREE.Color(c).getHSL(h); let s = srf;
      if (a < .99) { p.roughness = .06; p.envMapIntensity = 1.5; } else if (srf) { const r = { galv: .42, foil: .34, flexd: .5, met: .38, pnt: .5, plaster: .92, conc: .88, slab: .62, brick: .95, block: .97, panel: .42, sheet: .38, alu: .35, plank: .62, acou: .98, tile: .22, epoxy: .16, grass: 1, ground: .95, wood: .5 }; p.roughness = r[srf] ?? .8; if (srf === 'sheet') p.metalness = .35; const mt = { galv: .5, foil: .8, flexd: .75, met: .7 }[srf]; if (mt) { p.metalness = mt; p.envMapIntensity = 1.15; } if (srf === 'alu') p.metalness = .5; }
      else if (METAL.has(c)) { p.metalness = .78; p.roughness = .36; p.envMapIntensity = 1.15; } else if (WOOD.has(c)) { s = 'wood'; p.roughness = .5; } else if (CONC.has(c)) { s = 'conc'; p.roughness = .9; } else if (LEAF.has(c)) { s = 'leaf'; p.roughness = .85; } else if (h.l < .22) p.roughness = .5; else if (h.l > .82) p.roughness = .38; else if (h.s > .45) p.roughness = .34; else p.roughness = .46;
      return mats[id] = std(p, s); }
    // วัสดุของแบบอ้างอิง 3 มิติที่นำเข้า (ไม่ใช้แคช เพราะถูกทิ้งเมื่อเปลี่ยนแบบ)
    const refMat = (c, a, side) => std({ color: c, side, transparent: a < 1, opacity: a, depthWrite: a > .95, roughness: a < .95 ? .2 : .6, metalness: 0 }, '');
    const FR = { wood: .42, carpet: 1, tile: .2 };
    const floorMap = (map, k) => std({ map, color: 0xe6e6e6, roughness: /carpet|grass|turf/.test(k) ? 1 : /conc|asph|gravel|pav|wash|deck/.test(k) ? .85 : /wood|vinyl|lam|spc/.test(k) ? .42 : /epoxy|pu|marble|granit|gloss/.test(k) ? .14 : .26 }, '');
    // สีพื้นตามประเภทห้อง ลดความสดลงให้เหมือนวัสดุจริง
    function roomFloor(cls, c) { const k = /toilet|kitchen|living|bed|office|shop|meet|lobby|corr|gen/.test(cls) ? ['tile', 0xdedcd6, .8] : /clean|lab|iso|gmp|pack/.test(cls) ? ['epoxy', 0xd3dcd9, .7] : ['slab', 0xbdbcb7, .8]; return mat(new THREE.Color(c).lerp(new THREE.Color(k[1]), k[2]).getHex(), 1, k[0]); }

    // ---------- ท้องฟ้าสำหรับแสงสะท้อน ----------
    function sky() { const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 24), P = g.attributes.position, col = []; for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 50, c = y > 0 ? new THREE.Color(1.02, 1.05, 1.08).lerp(new THREE.Color(.5, .68, .95), Math.pow(y, .55)) : new THREE.Color(.62, .61, .58).lerp(new THREE.Color(.36, .36, .34), Math.min(1, -y * 3)); col.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const w = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }); for (const [x, y, z, a, b] of [[-26, 30, 20, 13, 8], [24, 24, -22, 9, 6], [4, 34, 6, 16, 3]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), w); w.side = THREE.DoubleSide; m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
      const pm = new THREE.PMREMGenerator(R), t = pm.fromScene(s, .03).texture; pm.dispose(); g.dispose(); return t; }
    function bg() { if (RL.dark) { if (bgD) return bgD; const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#2f3942'); g.addColorStop(.55, '#5b6873'); g.addColorStop(1, '#333d46'); x.fillStyle = g; x.fillRect(0, 0, 8, 256); return bgD = new THREE.CanvasTexture(c); } if (bgT) return bgT; const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#b9d2e4'); g.addColorStop(.55, '#dfe9ee'); g.addColorStop(1, '#eef1ef'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); return bgT = new THREE.CanvasTexture(c); }

    // ---------- แสง ----------
    function base() { amb0 = 1; sunI = 2.1; domeI = 1.35; dirS.set(-.52, .74, .43).normalize(); if (scene.background !== null) scene.background = bg(); lights(); }
    function day(d, p) { amb0 = .05 + .3 * d; sunI = .55 * d; domeI = .42 * d; dirS.copy(p).normalize(); if (dirS.y < .25) { dirS.y = .25; dirS.normalize(); } lights(); }
    function put(l, d) { l.position.copy(C).addScaledVector(d, rad * 2); l.target.position.copy(C); l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
    function lights() { hemi.intensity = .28 * amb0; sun.intensity = sunI; sun.color.set(0xfff3e0); dome.intensity = 0; A.amb.value = amb0 * .8; put(sun, dirS); R.shadowMap.needsUpdate = true; RL.dirty(); }
    function set(v) { RL.on = v; dome.visible = v; sun.castShadow = dome.castShadow = v; R.shadowMap.enabled = v; if (v) { env = env || sky(); scene.environment = env; base(); } else { scene.environment = null; sun.color.set(0xffffff); hemi.intensity = .95; sun.intensity = .5; sun.position.set(-40, 60, 30); sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld(); scene.background = new THREE.Color(0xe4ebe8); } RL.dirty(); }

    // ---------- หลังสร้างฉาก ----------
    let walls = [];
    function after(world, site, green, gz = 0) { walls = []; if (!RL.on) return; const bx = new THREE.Box3(); world.children.forEach(g => { if (g.userData.ground || g.type === 'GridHelper') { if (g.isMesh) g.receiveShadow = true; return; } if (g.userData.wall) walls.push(g); let mesh = 0; g.traverse(n => { if (n.isMesh) { mesh = 1; const m = n.material; n.receiveShadow = true; n.castShadow = !m.transparent || m.opacity > .6; } }); if (mesh) bx.expandByObject(g); });
      bx.expandByPoint(new THREE.Vector3(0, -gz, 0)); bx.expandByPoint(new THREE.Vector3(site.L, 0, -site.W)); bx.getCenter(C); rad = Math.max(3, bx.getSize(new THREE.Vector3()).length() / 2 * 1.02);
      for (const l of [sun, dome]) { const c = l.shadow.camera; c.left = c.bottom = -rad; c.right = c.top = rad; c.far = rad * 4; c.updateProjectionMatrix(); l.shadow.normalBias = Math.min(.08, rad * 2 / 2048 * 2); l.shadow.bias = -.0004; }
      if (!gnd) { gnd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); const m = std({ color: 0xa9aca4, roughness: .95, transparent: true, depthWrite: false }, 'ground'); m.userData.g = { value: new THREE.Vector3() }; m.userData.k = { value: 0 }; gnd.material = m; gnd.rotation.x = -Math.PI / 2; gnd.geometry.userData.keep = 1; gnd.receiveShadow = true; gnd.renderOrder = -5; gnd.userData.ground = 1; gnd.raycast = () => {}; }
      const r = Math.max(rad * 3.2, 25); gnd.scale.set(r, r, 1); gnd.position.set(C.x, -.065 - gz, C.z); gnd.material.userData.g.value.set(C.x, C.z, r); gnd.material.userData.k.value = green ? 1 : 0; world.add(gnd); seen = null; put(sun, dirS); R.shadowMap.needsUpdate = true; RL.dirty(); }
    // ทะลุผนังแบบบ้านตุ๊กตา: ผนังนอกด้านที่กล้องอยู่จึงโปร่ง ด้านอื่นทึบตามจริง
    let seen = null; function ghosts(cam) { let k = ''; const p = cam.position, f = []; for (const g of walls) { const w = g.userData.wall, on = w.x && !cam.isOrthographicCamera && (p.x - w.p.x) * w.n.x + (p.z - w.p.z) * w.n.z > .05; f.push(on); k += on ? 1 : 0; } if (k === seen) return; seen = k; walls.forEach((g, i) => g.children.forEach(n => { if (n.userData.wm) { n.material = f[i] ? n.userData.wg : n.userData.wm; n.castShadow = !f[i] && n.userData.wm.opacity > .6; } else if (n.userData.we) n.visible = f[i]; })); if (walls.length) R.shadowMap.needsUpdate = true; }

    // ---------- เก็บภาพสะสม ----------
    let rtS = null, rtA = null, qs = null, qc = null, qm = null, add = null, out = null; const okF = R.capabilities.isWebGL2 && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'));
    function rts(w, h) { if (rtS && rtS.width === w && rtS.height === h) return; if (rtS) { rtS.depthTexture.dispose(); rtS.dispose(); rtA.dispose(); } const p = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; rtS = new THREE.WebGLRenderTarget(w, h, p); rtS.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); rtA = new THREE.WebGLRenderTarget(w, h, { ...p, type: THREE.HalfFloatType, depthBuffer: false });
      if (!qs) { qs = new THREE.Scene(); qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const v = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}'; add = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: v, fragmentShader: 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,u).rgb,1.);}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true }); out = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, n: { value: 1 }, a: { value: 1 } }, vertexShader: v, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform float n,a;void main(){vec3 c=texture2D(t,u).rgb/n;gl_FragColor=vec4(c,a);}', depthTest: false, depthWrite: false, transparent: true }); qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), add); qm.frustumCulled = false; qs.add(qm); } }
    const vdc = (i, b) => { let r = 0, f = 1 / b; while (i) { r += f * (i % b); i = Math.floor(i / b); f /= b; } return r; }, T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), D = new THREE.Vector3();
    function sample(cam, i, w, h) { // แสงฟ้า 1 ทิศ + แดดขยับเล็กน้อย + ขยับกล้องไม่ถึงพิกเซล
      const a = vdc(i + 1, 2), b = vdc(i + 1, 3), z = .06 + .94 * a, r = Math.sqrt(1 - z * z), t = b * Math.PI * 2; D.set(Math.cos(t) * r, z, Math.sin(t) * r); put(dome, D); dome.intensity = domeI; A.amb.value = amb0 * .38; hemi.intensity = .1 * amb0;
      T1.set(0, 1, 0).cross(dirS).normalize(); T2.crossVectors(dirS, T1); const k = Math.sqrt(vdc(i + 1, 5)) * .022, g = vdc(i + 1, 7) * 6.283; put(sun, D.copy(dirS).addScaledVector(T1, Math.cos(g) * k).addScaledVector(T2, Math.sin(g) * k).normalize()); R.shadowMap.needsUpdate = true;
      cam.setViewOffset(w, h, vdc(i + 1, 2) - .5, vdc(i + 1, 3) - .5, w, h); R.setRenderTarget(rtS); R.clear(); R.render(scene, cam); cam.clearViewOffset(); const ac = R.autoClear; R.autoClear = false; R.setRenderTarget(rtA); if (!i) { const c = R.getClearColor(new THREE.Color()).clone(), ca = R.getClearAlpha(); R.setClearColor(0, 0); R.clear(); R.setClearColor(c, ca); } qm.material = add; add.uniforms.t.value = rtS.texture; R.render(qs, qc); R.setRenderTarget(null); R.autoClear = ac; }
    function show(n, a) { const ac = R.autoClear; R.autoClear = false; qm.material = out; out.uniforms.t.value = rtA.texture; out.uniforms.n.value = n; out.uniforms.a.value = a; R.render(qs, qc); R.autoClear = ac; }
    function rest() { hemi.intensity = .28 * amb0; dome.intensity = 0; A.amb.value = amb0 * .8; put(sun, dirS); R.shadowMap.needsUpdate = true; }

    let dirty = true, km = new Float32Array(32), t0 = 0, tl = 0, slow = 0, lvl = 0; RL.dirty = () => { dirty = true; };
    const sz = new THREE.Vector2();
    // คืนค่า true เมื่อวาดเฟรมใหม่
    RL.frame = cam => { const now = performance.now(), M = cam.matrixWorld.elements, P = cam.projectionMatrix.elements; cam.updateMatrixWorld(); let mv = dirty; for (let i = 0; i < 16; i++) { if (Math.abs(km[i] - M[i]) > 2e-4 || Math.abs(km[i + 16] - P[i]) > 1e-5) mv = true; }
      if (mv) { km.set(M, 0); km.set(P, 16); if (RL.n) { rest(); RL.n = 0; } dirty = false; ghosts(cam); R.render(scene, cam); if (tl && now - tl < 400) { slow = slow * .9 + (now - tl) * .1; if (slow > 75 && lvl < 2) { lvl++; slow = 30; if (lvl === 1) { R.setPixelRatio(1); o.size(); } else RL.max = 24; } } tl = t0 = now; return true; }
      tl = 0; if (!RL.still || !okF || RL.n >= RL.max || now - t0 < 260 || document.hidden) return false; R.getDrawingBufferSize(sz); rts(sz.x, sz.y); const s = performance.now(); do { sample(cam, RL.n++, sz.x, sz.y); } while (RL.n < RL.max && performance.now() - s < 9 && RL.n % 4); if (RL.n >= Math.min(12, RL.max)) show(RL.n, RL.n >= RL.max ? 1 : .22); if (RL.n >= RL.max) rest(); return false; };
    // ภาพนิ่งคุณภาพสูง (ใช้กับรายงานและปุ่มบันทึกภาพ)
    RL.hq = (cam, w, h, n) => { ghosts(cam); if (!okF) { R.render(scene, cam); return; } rts(w, h); const gl = R.getContext(), px = new Uint8Array(4), t = performance.now(); let k = 0; while (k < n && (k < 6 || performance.now() - t < 7000)) { sample(cam, k++, w, h); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } show(k, 1); rest(); RL.n = 0; dirty = true; };
    return Object.assign(RL, { mat, refMat, floorMap, roomFloor, wallSrf, set, base, day, after, bg, A });
  }
  window.BREAL = { init };
})();
