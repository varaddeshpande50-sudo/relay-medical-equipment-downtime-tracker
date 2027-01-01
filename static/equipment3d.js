// 3D equipment: one model per device type, pictures for every page, a hospital floor and a turnable viewer.
// Everything is modelled here in code. Three.js is stored beside this file, so it works offline.
import * as THREE from './three.module.min.js';

const C = {shell:'#f1f5f7', soft:'#d5e0e6', grey:'#9fb3bf', dark:'#1c3a4e', screen:'#0d2b3d', steel:'#b9c8d1', teal:'#12a08d', blue:'#4a86e8',
  red:'#e2513b', amber:'#f2a93b', green:'#4fe0a0', sky:'#69c8ff', yellow:'#ffd166', glass:'#a8dcef'};
export const stateColour = {down:'#e2513b', repair:'#e79a2c', up:'#12a08d'};

/* ---------- Model kit ---------- */
function roundBox(w, h, d, r) {
  r = Math.min(r, w/2, h/2, d/2);
  const n = 5, geometry = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(), p = geometry.attributes.position, m = geometry.attributes.normal;
  const half = .5/n, v = new THREE.Vector3(), q = new THREE.Vector3(), core = new THREE.Vector3(w/2-r, h/2-r, d/2-r);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    q.set(v.x-Math.sign(v.x)*half, v.y-Math.sign(v.y)*half, v.z-Math.sign(v.z)*half).normalize();
    p.setXYZ(i, core.x*Math.sign(v.x)+q.x*r, core.y*Math.sign(v.y)+q.y*r, core.z*Math.sign(v.z)+q.z*r);
    m.setXYZ(i, q.x, q.y, q.z);
  }
  return geometry;
}
function kit() {
  const sets = {lit:[], glow:[]}, turn = new THREE.Euler(), matrix = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const add = (geometry, at, colour, {rot = [0, 0, 0], glow = false, scale} = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    matrix.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(turn.set(...rot)), scale ? new THREE.Vector3(...scale) : one);
    g.applyMatrix4(matrix);
    const tint = new THREE.Color(colour), count = g.attributes.position.count, colours = g.attributes.color?.array || new Float32Array(count*3);
    if (!g.attributes.color) for (let i = 0; i < count; i++) tint.toArray(colours, i*3);
    sets[glow ? 'glow' : 'lit'].push([g.attributes.position.array, g.attributes.normal.array, colours]);
  };
  const k = {
    box:(size, at, colour, o = {}) => add(roundBox(...size, o.r ?? .03), at, colour, o),
    cyl:(top, bottom, h, at, colour, o = {}) => add(new THREE.CylinderGeometry(top, bottom, h, o.seg || 28), at, colour, o),
    ball:(r, at, colour, o = {}) => add(new THREE.SphereGeometry(r, 24, 16), at, colour, o),
    ring:(r, t, at, colour, o = {}) => add(new THREE.TorusGeometry(r, t, 10, 36, o.arc || Math.PI*2), at, colour, o),
    tube:(points, r, colour, o = {}) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)), false, 'catmullrom', o.tight ? 0 : .5), o.steps || points.length*7, r, 7), [0, 0, 0], colour, o),
    feet(w, d, y = .06) { for (const x of [-w/2, w/2]) for (const z of [-d/2, d/2]) k.cyl(.055, .055, .05, [x, y, z], C.dark, {rot:[0, 0, Math.PI/2], seg:16}); },
    stand(h, w = .5) { k.cyl(.028, .028, h, [0, h/2+.1, 0], C.steel); for (const a of [0, 1, 2, 3, 4]) { const t = a/5*Math.PI*2; k.box([w/2, .04, .06], [Math.cos(t)*w/4, .12, Math.sin(t)*w/4], C.grey, {rot:[0, -t, 0], r:.02}); k.ball(.04, [Math.cos(t)*w/2, .05, Math.sin(t)*w/2], C.dark); } },
    screen(w, h, at, lines = [], o = {}) {
      const tilt = o.tilt || 0, spot = (x, y, z = 0) => { const c = Math.cos(tilt), s = Math.sin(tilt); return [at[0]+x, at[1]+y*c-z*s, at[2]+y*s+z*c]; };
      // Curved glass that bulges toward the viewer, inside a raised frame.
      const bulge = o.bulge ?? Math.min(w, h)*.42, dome = (x, y) => bulge*Math.max(0, 1-(2*x/w)**2)**.6*Math.max(0, 1-(2*y/h)**2)**.6;
      const sheet = (x0, y0, sw, sh, colour, lift, option) => {
        const g = new THREE.PlaneGeometry(sw, sh, 18, 14), p = g.attributes.position;
        const shade = new Float32Array(p.count*3), light = new THREE.Color('#4f9dbd'), mixed = new THREE.Color();
        for (let i = 0; i < p.count; i++) {
          const x = x0+p.getX(i), y = y0+p.getY(i), near = Math.max(0, 1-Math.hypot(x/w+.16, (y/h-.2)*.9)*1.75);
          p.setXYZ(i, ...spot(x, y, dome(x, y)+lift));
          mixed.set(colour); if (!option) mixed.lerp(light, near*near*.75); mixed.toArray(shade, i*3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
        g.computeVertexNormals();
        add(g, [0, 0, 0], colour, option);
      };
      sheet(0, 0, w, h, C.screen, .012);
      sheet(-w*.2, h*.4, w*.42, h*.035, '#d6f1fb', .0145, {glow:true});
      sheet(-w*.42, h*.2, w*.025, h*.28, '#9ed2e6', .0145, {glow:true});
      const edge = Math.min(w, h)*.09, deep = .03+bulge*.12;
      for (const side of [-1, 1]) {
        k.box([w+edge*2, edge, deep], spot(0, side*(h+edge)/2, deep/2-.012), o.frame || C.grey, {rot:[tilt, 0, 0], r:edge*.45});
        k.box([edge, h+edge, deep], spot(side*(w+edge)/2, 0, deep/2-.012), o.frame || C.grey, {rot:[tilt, 0, 0], r:edge*.45});
      }
      lines.forEach(([kind, y, colour, from = -.44, to = .44]) => {
        const wave = {beat:[[0,0],[.18,0],[.24,.25],[.3,0],[.36,-.2],[.43,1],[.5,-.6],[.56,0],[.68,.18],[.76,0],[1,0]], sine:[...Array(13)].map((_, i)=>[i/12, Math.sin(i/12*Math.PI*4)*.5]), bar:[[0,0],[1,0]]}[kind];
        const reps = kind==='beat' && !o.single ? 2 : 1, points = [];
        for (let r = 0; r < reps; r++) wave.forEach(([x, a]) => { const px = w*(from+(to-from)*(x+r)/reps), py = h*(y+a*(o.amp || .11)); points.push(spot(px, py, dome(px, py)+.017)); });
        k.tube(points, o.line || .007, colour, {glow:true, tight:true, steps:points.length*4});
      });
    },
    done() {
      const build = list => {
        if (!list.length) return null;
        const geometry = new THREE.BufferGeometry();
        ['position', 'normal', 'color'].forEach((name, slot) => {
          const all = new Float32Array(list.reduce((n, part) => n+part[slot].length, 0));
          let at = 0;
          for (const part of list) { all.set(part[slot], at); at += part[slot].length; }
          geometry.setAttribute(name, new THREE.BufferAttribute(all, 3));
        });
        geometry.computeBoundingBox();
        return geometry;
      };
      return {lit:build(sets.lit), glow:build(sets.glow)};
    }
  };
  return k;
}

/* ---------- Devices ---------- */
const HALF = Math.PI/2;
const plans = {
  pump(k) {
    k.stand(1.5, .62); k.ring(.1, .012, [-.1, 1.6, 0], C.steel, {arc:Math.PI}); k.ring(.1, .012, [.1, 1.6, 0], C.steel, {arc:Math.PI});
    k.box([.19, .3, .07], [-.2, 1.42, 0], C.glass, {r:.035}); k.box([.15, .16, .075], [-.2, 1.36, 0], '#6fc3e2', {r:.03});
    k.tube([[-.2, 1.26, 0], [-.2, 1.12, .05], [-.27, .98, .1], [-.27, .72, .1], [-.1, .5, .16], [.08, .42, .2]], .009, '#dff4fb');
    k.box([.5, .42, .26], [0, .92, .08], C.shell, {r:.06}); k.box([.5, .07, .27], [0, .74, .08], C.teal, {r:.03});
    k.screen(.28, .19, [-.07, .97, .215], [['bar', .2, C.sky, -.4, .1], ['beat', -.12, C.green]], {single:true});
    for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) k.box([.05, .04, .03], [.135+x*.065, 1.03-y*.06, .215], y===2&&x ? C.red : C.grey, {r:.01});
    k.box([.16, .025, .05], [0, 1.145, .08], C.amber, {r:.012, glow:true});
  },
  monitor(k) {
    k.stand(1.0, .66); k.box([.3, .1, .2], [0, .98, 0], C.grey); k.box([.8, .58, .2], [0, 1.32, -.02], C.shell, {r:.09}); k.ball(.3, [0, 1.32, -.1], C.soft, {scale:[1.05, .72, .5]});
    k.screen(.66, .4, [0, 1.35, .08], [['beat', .28, C.green, -.44, .2], ['sine', 0, C.sky, -.44, .2], ['sine', -.28, C.yellow, -.44, .2], ['bar', .28, C.green, .3, .43], ['bar', 0, C.sky, .3, .43], ['bar', -.28, C.yellow, .3, .43]], {amp:.1, line:.009});
    for (let i = 0; i < 5; i++) k.box([.06, .028, .02], [-.24+i*.09, 1.1, .085], C.grey, {r:.01}); k.cyl(.026, .026, .03, [.29, 1.1, .085], C.teal, {rot:[HALF, 0, 0]});
    k.ring(.13, .02, [0, 1.6, 0], C.dark, {arc:Math.PI}); k.box([.34, .16, .24], [0, .55, 0], C.soft);
    k.tube([[.39, 1.25, 0], [.5, 1.1, .05], [.46, .85, .1], [.5, .66, .12]], .011, C.dark); k.box([.05, .1, .05], [.5, .62, .12], C.blue, {r:.02});
  },
  ecg(k) {
    k.box([.62, .05, .46], [0, .16, 0], C.grey); k.feet(.52, .36); for (const x of [-.26, .26]) k.box([.05, .7, .05], [x, .5, -.12], C.steel, {r:.02});
    k.box([.62, .04, .44], [0, .5, 0], C.soft); k.box([.26, .12, .3], [-.12, .58, .02], C.shell); k.box([.72, .05, .5], [0, .86, 0], C.soft);
    k.box([.66, .13, .44], [0, .95, .01], C.shell, {r:.04}); k.box([.54, .015, .17], [-.01, 1.018, .12], C.dark, {r:.006});
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) k.box([.045, .012, .04], [-.225+i*.054, 1.028, .07+r*.05], C.soft, {r:.006});
    k.box([.64, .43, .1], [0, 1.24, -.165], C.shell, {rot:[-.22, 0, 0], r:.05}); k.ball(.22, [0, 1.23, -.2], C.soft, {scale:[1.1, .72, .45]}); k.screen(.52, .31, [0, 1.245, -.11], [['beat', .24, C.sky], ['beat', -.2, C.sky]], {tilt:-.22, amp:.13});
    k.box([.2, .004, .26], [.16, .97, .3], '#fff7ef', {rot:[.5, 0, 0], r:.002});
    k.tube([[.34, .95, .05], [.45, .85, .1], [.44, .5, .14], [.48, .34, .1]], .01, C.dark); k.tube([[.34, .95, 0], [.5, .8, .02], [.5, .45, .03], [.44, .32, 0]], .01, C.red);
  },
  sterilizer(k) {
    k.box([1.02, 1.3, .86], [0, .74, 0], C.shell, {r:.07}); k.box([1.03, .09, .87], [0, .16, 0], C.dark, {r:.03}); k.feet(.8, .6, .05);
    k.cyl(.37, .37, .07, [-.08, .72, .43], C.grey, {rot:[HALF, 0, 0], seg:48}); k.cyl(.33, .36, .06, [-.08, .72, .48], C.soft, {rot:[HALF, 0, 0], seg:48});
    for (let i = 0; i < 8; i++) { const a = i/8*Math.PI*2; k.ball(.024, [-.08+Math.cos(a)*.3, .72+Math.sin(a)*.3, .51], C.grey); }
    k.ring(.16, .02, [-.08, .72, .57], C.dark); for (const a of [0, 1, 2]) k.box([.32, .025, .025], [-.08, .72, .57], C.dark, {rot:[0, 0, a*Math.PI/3], r:.01}); k.cyl(.05, .05, .12, [-.08, .72, .53], C.teal, {rot:[HALF, 0, 0]});
    k.screen(.2, .13, [.36, 1.2, .435], [['bar', .2, C.amber], ['bar', -.2, C.amber, -.44, .1]]); k.cyl(.075, .075, .03, [-.34, 1.2, .435], C.dark, {rot:[HALF, 0, 0]}); k.cyl(.06, .06, .034, [-.34, 1.2, .438], '#ffffff', {rot:[HALF, 0, 0]}); k.box([.01, .05, .01], [-.33, 1.215, .458], C.red, {rot:[0, 0, -.6], r:.004});
    k.cyl(.075, .075, .03, [-.14, 1.2, .435], C.dark, {rot:[HALF, 0, 0]}); k.cyl(.06, .06, .034, [-.14, 1.2, .438], '#ffffff', {rot:[HALF, 0, 0]}); k.box([.01, .05, .01], [-.15, 1.215, .458], C.red, {rot:[0, 0, .5], r:.004});
    [C.green, C.amber, C.red].forEach((c, i) => k.ball(.02, [.4, 1.02-i*.07, .435], c, {glow:true})); k.cyl(.04, .04, .22, [.3, 1.48, -.2], C.steel);
  },
  ultrasound(k) {
    k.box([.6, .12, .7], [0, .17, 0], C.grey, {r:.05}); k.feet(.48, .56); k.box([.44, .62, .46], [0, .52, -.04], C.shell, {r:.06}); for (let i = 0; i < 3; i++) k.box([.3, .02, .02], [0, .42+i*.05, .195], C.grey, {r:.008});
    k.box([.66, .08, .46], [0, .88, .1], C.shell, {rot:[.12, 0, 0], r:.035}); k.box([.52, .02, .28], [0, .925, .12], C.dark, {rot:[.12, 0, 0], r:.01});
    k.ball(.045, [0, .94, .17], C.sky); [-.18, -.1, .1, .18].forEach((x, i) => k.cyl(.022, .022, .03, [x, .945, .09], [C.teal, C.soft, C.soft, C.amber][i])); for (let i = 0; i < 7; i++) k.box([.035, .015, .025], [-.18+i*.06, .925, .22], C.soft, {rot:[.12, 0, 0], r:.006});
    k.cyl(.03, .03, .4, [0, 1.08, -.12], C.steel); k.box([.74, .51, .1], [0, 1.42, -.108], C.shell, {rot:[-.08, 0, 0], r:.05}); k.ball(.25, [0, 1.42, -.15], C.soft, {scale:[1.1, .74, .45]}); k.screen(.61, .38, [0, 1.42, -.052], [], {tilt:-.08});
    for (let i = 0; i < 6; i++) k.ring(.07+i*.036, .006, [0, 1.56, .125-i*.006], i%2 ? '#8fb9d1' : '#d3ebf7', {rot:[-.08, 0, Math.PI*1.25], arc:HALF, glow:true}); k.ball(.026, [.03, 1.42, .128], '#f6fbff', {glow:true, scale:[1.5, .8, .3]});
    [-1, 1].forEach(s => { k.cyl(.03, .03, .07, [s*.37, .9, .08], C.dark); k.cyl(.034, .02, .1, [s*.37, .96, .08], C.shell); k.tube([[s*.37, .87, .08], [s*.42, .6, .16], [s*.33, .4, .2], [s*.2, .5, .19]], .01, C.dark); });
  },
  centrifuge(k) {
    k.box([.62, .34, .62], [0, .2, 0], C.shell, {r:.08}); k.box([.56, .03, .56], [0, .025, 0], C.dark, {r:.012}); k.cyl(.27, .29, .06, [0, .39, -.03], C.grey, {seg:48}); k.cyl(.2, .26, .05, [0, .44, -.03], C.glass, {seg:48}); k.cyl(.05, .05, .05, [0, .48, -.03], C.dark);
    for (let i = 0; i < 6; i++) { const a = i/6*Math.PI*2; k.cyl(.02, .02, .03, [Math.cos(a)*.14, .475, -.03+Math.sin(a)*.14], i%2 ? C.red : C.blue); }
    k.screen(.2, .09, [-.1, .2, .31], [['bar', 0, C.green, -.38, .2]]); k.cyl(.04, .04, .04, [.12, .2, .315], C.teal, {rot:[HALF, 0, 0]}); k.box([.06, .04, .02], [.22, .2, .31], C.red, {r:.01});
  },
  oximeter(k) {
    k.box([.4, .3, .2], [0, .18, 0], C.shell, {r:.05}); k.box([.36, .04, .22], [0, .025, .01], C.dark, {r:.015}); k.screen(.31, .17, [0, .205, .1], [['beat', .18, C.green, -.44, .15], ['sine', -.22, C.sky, -.44, .15], ['bar', .18, C.green, .26, .42], ['bar', -.22, C.sky, .26, .42]], {line:.006});
    for (let i = 0; i < 4; i++) k.box([.035, .02, .015], [-.1+i*.06, .085, .102], i ? C.grey : C.teal, {r:.006}); k.ring(.08, .013, [0, .32, 0], C.dark, {arc:Math.PI});
    k.tube([[.2, .15, .05], [.32, .12, .1], [.36, .05, .22], [.28, .03, .32], [.2, .05, .33]], .009, C.dark); k.box([.14, .05, .08], [.14, .075, .33], C.blue, {r:.024, rot:[0, 0, .12]}); k.box([.14, .04, .08], [.14, .028, .33], C.soft, {r:.018}); k.ball(.012, [.1, .06, .374], C.red, {glow:true});
  },
  suction(k) {
    k.box([.62, .1, .42], [0, .16, 0], C.grey, {r:.04}); k.feet(.5, .32); k.box([.34, .46, .36], [-.12, .44, 0], C.shell, {r:.06}); k.cyl(.07, .07, .03, [-.12, .54, .185], C.dark, {rot:[HALF, 0, 0]}); k.cyl(.056, .056, .034, [-.12, .54, .188], '#fff', {rot:[HALF, 0, 0]}); k.box([.01, .05, .01], [-.11, .555, .207], C.red, {rot:[0, 0, -.6], r:.004});
    k.cyl(.03, .03, .04, [-.19, .38, .19], C.teal, {rot:[HALF, 0, 0]}); k.box([.06, .035, .02], [-.07, .38, .185], C.red, {r:.01});
    k.cyl(.105, .095, .36, [.2, .4, .02], C.glass); k.cyl(.098, .092, .14, [.2, .3, .02], '#e79b8f'); k.cyl(.11, .11, .05, [.2, .6, .02], C.blue); k.cyl(.02, .02, .06, [.17, .64, .02], C.dark); k.cyl(.02, .02, .06, [.23, .64, .02], C.dark);
    k.tube([[.17, .66, .02], [.12, .78, .02], [0, .76, 0], [-.05, .66, 0]], .013, '#e6eef2'); k.tube([[.23, .66, .02], [.32, .78, .06], [.4, .6, .14], [.36, .32, .2], [.3, .24, .24]], .013, '#e6eef2'); k.tube([[-.32, .5, -.1], [-.36, .92, -.12], [0, .98, -.12], [.12, .92, -.12]], .017, C.dark); k.box([.03, .5, .03], [-.31, .45, -.14], C.dark, {r:.01});
  },
  ventilator(k) {
    k.box([.56, .08, .5], [0, .15, 0], C.grey, {r:.035}); k.feet(.46, .4); k.box([.14, .6, .14], [0, .48, -.04], C.steel, {r:.04}); k.box([.5, .42, .4], [0, .94, 0], C.shell, {r:.06}); k.box([.51, .06, .41], [0, .77, 0], C.blue, {r:.025}); k.box([.58, .44, .1], [0, 1.4, .03], C.shell, {rot:[-.12, 0, 0], r:.05});
    k.screen(.47, .32, [0, 1.4, .087], [['sine', .26, C.yellow], ['beat', 0, C.green], ['sine', -.26, C.sky]], {tilt:-.12, amp:.1}); k.box([.1, .1, .08], [0, 1.17, 0], C.grey); [-.14, -.04].forEach(x => k.cyl(.03, .03, .05, [x, .92, .21], C.dark, {rot:[HALF, 0, 0]}));
    [0, .06].forEach(o => k.tube([[-.14+o*1.7, .92, .23], [-.3+o, .84, .36], [-.42+o, 1.05, .34], [-.46+o, 1.3, .22], [-.4+o, 1.2, .1]], .02, o ? '#8fc1ec' : '#dfe9ee', {steps:44}));
  },
  defibrillator(k) {
    k.box([.56, .36, .26], [0, .21, 0], C.shell, {r:.06}); k.box([.57, .08, .27], [0, .07, 0], C.red, {r:.03}); k.ring(.16, .022, [0, .4, 0], C.dark, {arc:Math.PI}); k.screen(.27, .18, [-.09, .25, .13], [['beat', .1, C.green], ['bar', -.3, C.amber, -.4, .1]]);
    k.cyl(.038, .038, .04, [.16, .3, .135], C.amber, {rot:[HALF, 0, 0]}); k.cyl(.038, .038, .04, [.16, .2, .135], C.red, {rot:[HALF, 0, 0]}); [-.33, .33].forEach(x => { k.box([.07, .2, .13], [x, .27, 0], C.dark, {r:.03}); k.box([.05, .1, .05], [x, .4, 0], C.grey, {r:.02}); });
  },
  xray(k) {
    k.box([.7, .1, .9], [0, .14, 0], C.grey, {r:.04}); k.feet(.58, .74); k.box([.54, .56, .5], [0, .46, -.16], C.shell, {r:.07}); k.box([.12, 1.4, .12], [0, 1.0, -.2], C.steel, {r:.03}); k.box([.1, .1, .8], [0, 1.6, .12], C.steel, {r:.03}); k.box([.3, .24, .28], [0, 1.52, .5], C.shell, {r:.05}); k.cyl(.09, .12, .12, [0, 1.35, .5], C.dark);
    k.box([.2, .012, .2], [0, 1.285, .5], C.yellow, {r:.005, glow:true}); k.screen(.34, .2, [0, .8, .02], [['bar', .2, C.sky], ['bar', -.2, C.sky, -.44, .1]], {tilt:-.9}); k.ring(.2, .016, [0, .84, -.46], C.dark, {arc:Math.PI});
  },
  bed(k) {
    k.box([.78, .08, 1.7], [0, .42, 0], C.grey, {r:.03}); k.box([.74, .12, 1.06], [0, .54, .3], C.blue, {r:.05}); k.box([.74, .12, .62], [0, .67, -.46], C.blue, {rot:[.5, 0, 0], r:.05}); k.box([.46, .09, .26], [0, .84, -.56], '#ffffff', {rot:[.5, 0, 0], r:.04}); k.box([.84, .42, .06], [0, .62, -.88], C.shell, {r:.03}); k.box([.84, .28, .06], [0, .55, .88], C.shell, {r:.03});
    for (const x of [-.41, .41]) { k.tube([[x, .56, -.3], [x, .8, -.26], [x, .8, .3], [x, .56, .34]], .014, C.steel); } for (const z of [-.6, .6]) k.box([.5, .26, .08], [0, .26, z], C.steel, {r:.03}); k.feet(.6, 1.3, .07);
  },
  cart(k) {
    k.box([.66, .06, .48], [0, .15, 0], C.grey, {r:.025}); k.feet(.54, .36); k.box([.6, .52, .44], [0, .44, 0], C.shell, {r:.05}); [.3, .45, .6].forEach((y, i) => { k.box([.52, .12, .02], [0, y, .225], i===2 ? C.teal : C.soft, {r:.01}); k.box([.16, .018, .03], [0, y, .245], C.dark, {r:.008}); });
    k.box([.68, .04, .5], [0, .73, 0], C.grey, {r:.018}); k.box([.36, .24, .18], [0, .88, 0], C.shell, {r:.04}); k.screen(.27, .15, [0, .89, .092], [['beat', 0, C.green]]);
  },
  table(k) { k.box([.78, .04, .6], [0, .7, 0], C.soft, {r:.018}); k.box([.7, .03, .52], [0, .26, 0], C.soft, {r:.014}); for (const x of [-.34, .34]) for (const z of [-.25, .25]) k.cyl(.018, .018, .64, [x, .39, z], C.steel, {seg:12}); k.feet(.68, .5, .05); }
};
const onTable = new Set(['centrifuge', 'oximeter', 'defibrillator']);
const models = {};
const model = kind => models[kind] ??= (() => { const k = kit(); (plans[kind] || plans.cart)(k); return k.done(); })();

/* ---------- One hidden renderer draws every picture ---------- */
let renderer, room, lost = false;
const shell = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.42, metalness:.04}), glow = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});
function start() {
  if (renderer) return !lost;
  try { renderer = new THREE.WebGLRenderer({alpha:true, antialias:true}); }
  catch { lost = true; renderer = {}; return false; }
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; document.body.classList.remove('art'); });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const studio = new THREE.Scene(), lamp = (w, h, at, power, colour = '#fff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color:new THREE.Color(colour).multiplyScalar(power), side:THREE.DoubleSide}));
    m.position.set(...at); m.lookAt(0, 0, 0); studio.add(m);
  };
  studio.background = new THREE.Color('#8fa3b0');
  lamp(9, 9, [0, 8, 1], 3.2); lamp(4, 8, [-8, 2, 4], 2.2, '#dcefff'); lamp(3, 8, [8, 3, -3], 2.4, '#fff0dc');
  room = new THREE.PMREMGenerator(renderer).fromScene(studio, .03).texture;
  return true;
}
function newScene(shadow) {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff6ea', 1.7);
  scene.environment = room; scene.environmentIntensity = .75;
  sun.position.set(4, 8, 5);
  if (shadow) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 5; }
  scene.add(sun, sun.target);
  scene.userData.sun = sun;
  return scene;
}
function figure(kind, shadow) {
  const group = new THREE.Group(), {lit, glow:bright} = model(kind);
  const add = (geometry, material, y = 0) => { if (!geometry) return; const m = new THREE.Mesh(geometry, material); m.position.y = y; m.castShadow = m.receiveShadow = shadow; group.add(m); };
  const lift = shadow==='floor' && onTable.has(kind) ? .72 : 0;
  if (lift) add(model('table').lit, shell);
  add(lit, shell, lift); add(bright, glow, lift);
  return group;
}
function paint(canvas, scene, camera) {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
  if (!w || !h || lost) return false;
  if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) { canvas.width = Math.round(w*ratio); canvas.height = Math.round(h*ratio); }
  renderer.setSize(canvas.width, canvas.height, false);
  camera.aspect = w/h; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const pen = canvas.getContext('2d');
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(renderer.domElement, 0, 0);
  return true;
}
const look = (camera, target, distance, turn, tilt) => {
  camera.position.set(target.x+Math.sin(turn)*Math.cos(tilt)*distance, target.y+Math.sin(tilt)*distance, target.z+Math.cos(turn)*Math.cos(tilt)*distance);
  camera.lookAt(target);
};
const frameOf = object => { const box = new THREE.Box3().setFromObject(object), ball = box.getBoundingSphere(new THREE.Sphere()); return {box, centre:ball.center, radius:ball.radius}; };

/* ---------- Small pictures for every page ---------- */
export function drawPictures() {
  if (!start()) return false;
  const scene = newScene(false), camera = new THREE.PerspectiveCamera(22, 1, .1, 60), rules = [];
  renderer.setSize(240, 240, false);
  for (const kind of Object.keys(plans)) {
    if (kind==='table') continue;
    const item = figure(kind, false);
    scene.add(item);
    const {centre, radius} = frameOf(item);
    look(camera, centre, radius/Math.sin(11*Math.PI/180)*.93, .55, .24);
    camera.aspect = 1; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    rules.push(`[data-art=${kind}]{background-image:url(${renderer.domElement.toDataURL('image/png')})}`);
    scene.remove(item);
  }
  const style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.append(style);
  document.body.classList.add('art');
  return true;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Draws only while something moves. A still scene costs nothing.
function animator(step) {
  let frame = 0, last = 0;
  const loop = now => {
    const dt = Math.min(.05, last ? (now-last)/1000 : .016); last = now;
    frame = step(calm.matches ? 9 : dt) ? requestAnimationFrame(loop) : 0;
    if (!frame) last = 0;
  };
  return () => { frame ||= requestAnimationFrame(loop); };
}
const ease = (from, to, dt, speed = 6) => Math.abs(to-from)<.0008 ? to : from+(to-from)*(1-Math.exp(-dt*speed));

/* ---------- A device you can turn ---------- */
export function viewer(canvas, kind, colour, {idle = false, plinth = true} = {}) {
  if (!start()) return false;
  const scene = newScene(true), camera = new THREE.PerspectiveCamera(24, 1, .1, 60), item = figure(kind, true);
  scene.add(item);
  const {box, centre, radius} = frameOf(item), sun = scene.userData.sun;
  sun.target.position.copy(centre); sun.position.copy(centre).add(new THREE.Vector3(2, 5, 3));
  Object.assign(sun.shadow.camera, {left:-2, right:2, top:2, bottom:-2, far:12});
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius*.98, radius*1.02, .05, 64), new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.6}));
  disc.position.set(centre.x, box.min.y-.027, centre.z); disc.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(radius*1.0, .014, 8, 90), new THREE.MeshBasicMaterial({color:colour, toneMapped:false}));
  band.rotation.x = HALF; band.position.set(centre.x, box.min.y-.002, centre.z);
  if (plinth) scene.add(disc);
  scene.add(band);
  let seen = true;
  let touched = false, sway = .4;
  canvas.addEventListener('pointerdown', () => { touched = true; }); canvas.addEventListener('keydown', () => { touched = true; });
  if (idle) new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) run(); }).observe(canvas);
  let turn = -.9, aim = .55, tilt = .26, tiltAim = .26, spin = 0, held = null;
  const run = animator(dt => {
    if (!canvas.isConnected) return false;
    if (!held && spin) { aim += spin*dt*60; spin *= Math.exp(-dt*4); if (Math.abs(spin)<.0006) spin = 0; }
    // Sways around the front until someone turns it by hand.
    const drift = idle && seen && !touched && !calm.matches && !canvas.closest('[data-still]');
    if (drift) { sway += dt*.7; aim = .3+Math.sin(sway)*.65; }
    turn = ease(turn, aim, dt, 7); tilt = ease(tilt, tiltAim, dt, 7);
    const fit = Math.max(1, .9/((canvas.clientWidth||1)/(canvas.clientHeight||1)));
    look(camera, centre, radius/Math.sin(12*Math.PI/180)*1.2*fit, turn, tilt);
    paint(canvas, scene, camera);
    return drift || turn!==aim || tilt!==tiltAim || !!spin;
  });
  canvas.onpointerdown = e => { held = [e.clientX, e.clientY]; spin = 0; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (!held) return;
    const dx = e.clientX-held[0], dy = e.clientY-held[1]; held = [e.clientX, e.clientY];
    aim -= dx*.011; spin = -dx*.004; tiltAim = Math.min(1.1, Math.max(.02, tiltAim+dy*.006)); run();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { held = null; run(); };
  canvas.onkeydown = e => { const move = {ArrowLeft:-.35, ArrowRight:.35}[e.key]; if (move) { e.preventDefault(); aim += move; run(); } };
  new ResizeObserver(run).observe(canvas);
  run();
  return {turn:step => { aim += step; run(); }, run};
}

/* ---------- The hospital floor ---------- */
// The element is made once and moved into each fresh page, so the view and selection survive updates.
export function hospitalFloor({onPick, limit = 48}) {
  if (!start()) return null;
  const root = document.createElement('div'), canvas = document.createElement('canvas'), pins = document.createElement('div');
  root.className = 'floor-view'; pins.className = 'floor-pins'; canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas, pins);
  const camera = new THREE.PerspectiveCamera(24, 1, .5, 200), ray = new THREE.Raycaster(), spot = new THREE.Vector3(), home = new THREE.Vector3();
  let scene, items = [], signature = '', dark = null, size = 6, selected = null, hover = null;
  const now = {x:0, y:.5, z:0, far:20, turn:.7, tilt:.62}, goal = {...now};
  let zoom = 1, spin = 0, held = null, moved = 0;

  function sign(text, width) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512*.3/width);
    const pen = c.getContext('2d');
    pen.fillStyle = dark ? '#cfe6ee' : '#23465c';
    let px = Math.min(c.height*.74, 60);
    pen.font = `700 ${px}px Bricolage, Inter, Arial, sans-serif`;
    const wide = pen.measureText(text).width;
    if (wide>492) pen.font = `700 ${px*492/wide}px Bricolage, Inter, Arial, sans-serif`;
    pen.textBaseline = 'middle'; pen.fillText(text, 10, c.height/2);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, .3), new THREE.MeshBasicMaterial({map:texture, transparent:true, toneMapped:false}));
    m.rotation.x = -HALF;
    return m;
  }
  function build(list) {
    scene?.traverse(o => { if (o.userData.own) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
    scene = newScene(true); items = []; pins.innerHTML = '';
    const groups = new Map();
    for (const d of list) { if (!groups.has(d.place)) groups.set(d.place, []); groups.get(d.place).push(d); }
    const step = 1.75, deep = 2.3, gap = .22, rows = [[]], most = Math.max(3.6, Math.sqrt(list.length*1.9)*step);
    let wide = 0;
    for (const [place, members] of groups) {
      const perRow = Math.max(1, Math.min(members.length, Math.floor(most/step))), w = Math.max(1, perRow)*step+.2, lines = Math.ceil(members.length/perRow);
      if (wide && wide+w>most+step) { rows.push([]); wide = 0; }
      rows.at(-1).push({place, members, perRow, w, d:lines*(deep-.5)+.5}); wide += w+gap;
    }
    const width = Math.max(...rows.map(r => r.reduce((s, g) => s+g.w+gap, -gap))), depth = rows.reduce((s, r) => s+Math.max(...r.map(g=>g.d))+gap, -gap);
    const own = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.userData.own = true; return m; };
    const ground = own(roundBox(width+.7, .16, depth+.7, .08), new THREE.MeshStandardMaterial({color:dark ? '#1b3a4d' : '#c9dbe4', roughness:.8}));
    ground.position.y = -.2; ground.receiveShadow = true; scene.add(ground);
    let z = -depth/2;
    for (const row of rows) {
      const tall = Math.max(...row.map(g=>g.d)), used = row.reduce((s, g) => s+g.w+gap, -gap), stretch = (width-used)/row.length;
      let x = -width/2;
      for (const g of row) {
        const w = g.w+stretch, slab = own(roundBox(w, .12, tall, .055), new THREE.MeshStandardMaterial({color:dark ? '#28516a' : '#ffffff', roughness:.7}));
        slab.position.set(x+w/2, -.06, z+tall/2); slab.receiveShadow = true; scene.add(slab);
        const text = sign(g.place, Math.min(w-.3, 2)); text.userData.own = true; text.position.set(x+.16+Math.min(w-.3, 2)/2, .006, z+tall-.2); scene.add(text);
        g.members.forEach((d, i) => {
          const column = i%g.perRow, line = Math.floor(i/g.perRow), inLine = Math.min(g.perRow, g.members.length-line*g.perRow), body = figure(d.kind, 'floor');
          const px = x+w/2+(column-(inLine-1)/2)*Math.min(step, w/inLine), pz = z+.98+line*(deep-.5);
          body.position.set(px, 0, pz); body.rotation.y = .12;
          const ring = own(new THREE.RingGeometry(.66, .76, 56), new THREE.MeshBasicMaterial({color:stateColour[d.state], toneMapped:false, side:THREE.DoubleSide}));
          ring.rotation.x = -HALF; ring.position.set(px, .012, pz);
          const wash = own(new THREE.CircleGeometry(.66, 48), new THREE.MeshBasicMaterial({color:stateColour[d.state], transparent:true, opacity:d.state==='up' ? .1 : .26, toneMapped:false}));
          wash.rotation.x = -HALF; wash.position.set(px, .008, pz);
          const target = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 1.2)); target.visible = false; target.position.set(px, .9, pz); target.userData.id = d.id; target.updateMatrixWorld();
          scene.add(body, ring, wash);
          const pin = document.createElement('button');
          pin.type = 'button'; pin.className = 'floor-pin '+d.state; pin.innerHTML = '<i></i><span></span>'; pin.lastChild.textContent = d.name;
          pin.setAttribute('aria-label', `${d.name}, ${d.place}, ${{down:'down', repair:'in repair', up:'working'}[d.state]}`);
          pin.onclick = () => pick(d.id);
          pin.onpointerenter = () => { hover = d.id; run(); }; pin.onpointerleave = () => { hover = null; run(); };
          pins.append(pin);
          const top = frameOf(body).box.max.y;
          items.push({d, body, ring, target, pin, top, lift:0});
        });
        x += w+gap;
      }
      z += tall+gap;
    }
    size = Math.hypot(width, depth)/2;
    const sun = scene.userData.sun, reach = size+1.5;
    sun.position.set(size*.5, 9+size, size*.8); Object.assign(sun.shadow.camera, {left:-reach, right:reach, top:reach, bottom:-reach, near:1, far:30+size*3}); sun.shadow.camera.updateProjectionMatrix();
    home.set(0, -.03*size, 0);
    pins.classList.toggle('many', items.length>14);
  }
  function aim() {
    const chosen = items.find(i=>i.d.id===selected), aspect = (canvas.clientWidth||900)/(canvas.clientHeight||460);
    const fit = size/Math.tan(12*Math.PI/180)*Math.max(.86, 1.3/aspect), close = 7.4*Math.max(1, 1.1/aspect);
    if (chosen) Object.assign(goal, {x:chosen.body.position.x, y:.86, z:chosen.body.position.z, far:close/zoom});
    else Object.assign(goal, {x:home.x, y:home.y, z:home.z, far:fit/zoom});
  }
  function place() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const i of items) {
      spot.set(i.body.position.x, i.top+.2+i.lift, i.body.position.z).project(camera);
      i.pin.style.transform = `translate(-50%,-100%) translate(${((spot.x+1)/2*w).toFixed(1)}px,${((1-spot.y)/2*h).toFixed(1)}px)`;
      i.pin.classList.toggle('on', i.d.id===selected);
      i.pin.hidden = Math.abs(spot.x)>1.02 || Math.abs(spot.y)>1.05;
      i.pin.style.zIndex = Math.round((1-spot.z)*1e4);
    }
  }
  const run = animator(dt => {
    if (!root.isConnected || !scene) return false;
    if (!held && spin) { goal.turn += spin*dt*60; spin *= Math.exp(-dt*4); if (Math.abs(spin)<.0005) spin = 0; }
    let busy = !!spin;
    for (const key in now) { now[key] = ease(now[key], goal[key], dt, 5); busy ||= now[key]!==goal[key]; }
    for (const i of items) {
      const up = i.d.id===selected ? .1 : i.d.id===hover ? .06 : 0;
      i.lift = ease(i.lift, up, dt, 10); busy ||= i.lift!==up;
      i.body.position.y = i.lift; const s = 1+i.lift*1.3; i.ring.scale.set(s, s, 1);
    }
    look(camera, spot.set(now.x, now.y, now.z).clone(), now.far, now.turn, now.tilt);
    camera.updateMatrixWorld();
    if (paint(canvas, scene, camera)) place();
    return busy;
  });
  const full = Math.PI*2, near = angle => angle+full*Math.round((goal.turn-angle)/full);
  function pick(id) {
    selected = id===selected ? null : id; zoom = 1; spin = 0;
    goal.turn = near(selected===null ? .7 : .5); goal.tilt = selected===null ? .62 : .42;  // Turn the chosen device to face the viewer.
    aim(); run(); onPick(selected);
  }
  const under = e => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({x:(e.clientX-box.left)/box.width*2-1, y:1-(e.clientY-box.top)/box.height*2}, camera);
    return ray.intersectObjects(items.map(i=>i.target), false)[0]?.object.userData.id ?? null;
  };
  canvas.onpointerdown = e => { held = [e.clientX, e.clientY]; moved = 0; spin = 0; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (held) {
      const dx = e.clientX-held[0], dy = e.clientY-held[1]; held = [e.clientX, e.clientY]; moved += Math.abs(dx)+Math.abs(dy);
      if (moved>5) { goal.turn -= dx*.007; spin = -dx*.0022; goal.tilt = Math.min(1.35, Math.max(.22, goal.tilt+dy*.005)); run(); }
    } else if (e.pointerType==='mouse') { const id = under(e); if (id!==hover) { hover = id; canvas.style.cursor = id===null ? 'grab' : 'pointer'; run(); } }
  };
  canvas.onpointerup = e => { const click = held && moved<=5; held = null; if (click) { const id = under(e); if (id!==null) pick(id); else if (selected!==null) pick(selected); } run(); };
  canvas.onpointercancel = () => { held = null; };
  canvas.onpointerleave = () => { if (hover!==null) { hover = null; run(); } };
  new ResizeObserver(() => { aim(); run(); }).observe(canvas);
  return {
    element:root,
    get selected() { return selected; },
    update(devices, isDark) {
      const list = devices.slice(0, limit), key = isDark+JSON.stringify(list);
      if (key!==signature) {
        const first = !signature;
        signature = key; dark = isDark; build(list);
        if (!items.some(i=>i.d.id===selected)) selected = null;
        aim(); if (first) Object.assign(now, goal, {far:goal.far*1.35, turn:goal.turn-.5});
      }
      run();
      return list.length;
    },
    pick, zoom(by) { zoom = Math.min(3, Math.max(.7, zoom*by)); aim(); run(); }, turn(by) { goal.turn += by; run(); },
    reset() { selected = null; zoom = 1; spin = 0; goal.turn = near(.7); goal.tilt = .62; aim(); run(); onPick(null); }
  };
}
