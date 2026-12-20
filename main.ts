// World's Worst Guard Dog: The Snack Heist
// A wordless cartoon, drawn entirely in code. Zero dependencies, no network.
// Writes entry.png into MAKEFUN_OUTPUT_DIR (fallback /output).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
void scriptDir; // paths resolve from the script, never from cwd

const W = 1024, H = 1024, SS = 2; // supersample 2x, then box-downscale
const CW = W * SS, CH = H * SS;
const buf = new Uint8Array(CW * CH * 3);

type RGB = [number, number, number];
const C = {
  ink: [38, 30, 46] as RGB,
  wall: [43, 74, 103] as RGB,
  wallDark: [32, 56, 82] as RGB,
  cabinet: [94, 58, 84] as RGB,
  cabinetDark: [74, 44, 67] as RGB,
  counter: [232, 184, 120] as RGB,
  counterEdge: [196, 138, 78] as RGB,
  floor: [58, 44, 74] as RGB,
  moon: [255, 238, 170] as RGB,
  night: [24, 34, 66] as RGB,
  dog: [245, 178, 92] as RGB,
  dogLight: [255, 220, 168] as RGB,
  dogDark: [199, 120, 52] as RGB,
  ear: [150, 84, 44] as RGB,
  nose: [52, 36, 44] as RGB,
  tongue: [244, 114, 140] as RGB,
  cap: [38, 92, 168] as RGB,
  capDark: [26, 66, 124] as RGB,
  gold: [255, 196, 64] as RGB,
  raccoon: [140, 148, 164] as RGB,
  raccoonLight: [226, 230, 238] as RGB,
  raccoonDark: [74, 80, 96] as RGB,
  mask: [44, 46, 60] as RGB,
  cookie: [216, 150, 78] as RGB,
  cookieDark: [160, 100, 48] as RGB,
  chip: [92, 54, 34] as RGB,
  jar: [168, 216, 228] as RGB,
  jarDark: [110, 170, 190] as RGB,
  sack: [120, 160, 92] as RGB,
  sackDark: [88, 122, 64] as RGB,
  red: [220, 70, 70] as RGB,
  white: [255, 252, 245] as RGB,
  cream: [255, 240, 210] as RGB,
};

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= CW || y >= CH) return;
  const i = (y * CW + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

// Generic filled shape: test(x,y) in 1024-space over a bounding box.
function fill(
  x0: number, y0: number, x1: number, y1: number,
  test: (x: number, y: number) => boolean, c: RGB,
): void {
  const ax = Math.max(0, Math.floor(x0 * SS)), bx = Math.min(CW - 1, Math.ceil(x1 * SS));
  const ay = Math.max(0, Math.floor(y0 * SS)), by = Math.min(CH - 1, Math.ceil(y1 * SS));
  for (let py = ay; py <= by; py++) {
    const y = (py + 0.5) / SS;
    for (let px = ax; px <= bx; px++) {
      const x = (px + 0.5) / SS;
      if (test(x, y)) setPx(px, py, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const r = Math.max(rx, ry) + 2;
  fill(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  }, c);
}
// Outlined ellipse: ink shell, then fill.
function oEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0, ow = 7): void {
  ellipse(cx, cy, rx + ow, ry + ow, C.ink, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}
function circle(cx: number, cy: number, r: number, c: RGB): void { ellipse(cx, cy, r, r, c); }
function oCircle(cx: number, cy: number, r: number, c: RGB, ow = 6): void {
  circle(cx, cy, r + ow, C.ink); circle(cx, cy, r, c);
}

function rrect(x: number, y: number, w: number, h: number, rad: number, c: RGB): void {
  fill(x - 2, y - 2, x + w + 2, y + h + 2, (px, py) => {
    const qx = Math.max(x + rad - px, px - (x + w - rad), 0);
    const qy = Math.max(y + rad - py, py - (y + h - rad), 0);
    return px >= x && px <= x + w && py >= y && py <= y + h && qx * qx + qy * qy <= rad * rad;
  }, c);
}
function oRrect(x: number, y: number, w: number, h: number, rad: number, c: RGB, ow = 7): void {
  rrect(x - ow, y - ow, w + 2 * ow, h + 2 * ow, rad + ow, C.ink);
  rrect(x, y, w, h, rad, c);
}

function poly(pts: [number, number][], c: RGB): void {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  fill(x0 - 2, y0 - 2, x1 + 2, y1 + 2, (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, c);
}

function line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const r = w / 2 + 2;
  fill(Math.min(x1, x2) - r, Math.min(y1, y2) - r, Math.max(x1, x2) + r, Math.max(y1, y2) + r, (x, y) => {
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    const ex = x1 + t * dx - x, ey = y1 + t * dy - y;
    return ex * ex + ey * ey <= (w / 2) * (w / 2);
  }, c);
}
function oLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, ow = 6): void {
  line(x1, y1, x2, y2, w + 2 * ow, C.ink);
  line(x1, y1, x2, y2, w, c);
}
// Curved stroke through quadratic bezier sample points.
function curve(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, c: RGB): void {
  let px = x1, py = y1;
  for (let i = 1; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    const x = u * u * x1 + 2 * u * t * cx + t * t * x2;
    const y = u * u * y1 + 2 * u * t * cy + t * t * y2;
    line(px, py, x, y, w, c);
    px = x; py = y;
  }
}
function oCurve(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, c: RGB, ow = 6): void {
  curve(x1, y1, cx, cy, x2, y2, w + 2 * ow, C.ink);
  curve(x1, y1, cx, cy, x2, y2, w, c);
}

function cookie(cx: number, cy: number, r: number, rot = 0): void {
  oCircle(cx, cy, r, C.cookie, 5);
  const chips: [number, number][] = [[-0.4, -0.3], [0.25, -0.45], [0.45, 0.2], [-0.15, 0.4], [-0.55, 0.25], [0.1, 0.05]];
  for (const [dx, dy] of chips) {
    const x = cx + (dx * Math.cos(rot) - dy * Math.sin(rot)) * r;
    const y = cy + (dx * Math.sin(rot) + dy * Math.cos(rot)) * r;
    circle(x, y, r * 0.16, C.chip);
  }
}
function sparkle(cx: number, cy: number, r: number, c: RGB): void {
  poly([[cx, cy - r], [cx + r * 0.28, cy - r * 0.28], [cx + r, cy], [cx + r * 0.28, cy + r * 0.28],
        [cx, cy + r], [cx - r * 0.28, cy + r * 0.28], [cx - r, cy], [cx - r * 0.28, cy - r * 0.28]], c);
}
function heart(cx: number, cy: number, s: number, c: RGB): void {
  circle(cx - s * 0.45, cy - s * 0.25, s * 0.55, c);
  circle(cx + s * 0.45, cy - s * 0.25, s * 0.55, c);
  poly([[cx - s * 0.95, cy], [cx + s * 0.95, cy], [cx, cy + s * 1.15]], c);
}

// ---------------- scene ----------------
// Wall + floor
rrect(-20, -20, 1064, 920, 0, C.wall);
for (let i = 0; i < 9; i++) line(0, 90 + i * 100, 1024, 90 + i * 100, 3, C.wallDark);
rrect(-20, 880, 1064, 164, 0, C.floor);
line(0, 880, 1024, 880, 8, C.ink);

// Window with moon (top right)
oRrect(700, 56, 268, 300, 26, C.night, 9);
circle(884, 140, 46, C.moon);
circle(862, 126, 40, C.night); // crescent bite
for (const [x, y, r] of [[748, 110, 7], [800, 200, 6], [742, 262, 8], [918, 250, 6], [852, 308, 7]] as [number, number, number][])
  sparkle(x, y, r * 2.2, C.cream);
line(834, 62, 834, 350, 12, C.cabinetDark);
line(706, 206, 962, 206, 12, C.cabinetDark);
rrect(688, 348, 292, 22, 10, C.cabinet);

// Upper cabinets (top left)
oRrect(48, 56, 330, 210, 18, C.cabinet, 8);
line(213, 64, 213, 258, 8, C.cabinetDark);
oRrect(76, 84, 112, 154, 12, C.cabinetDark, 4);
oRrect(238, 84, 112, 154, 12, C.cabinetDark, 4);
circle(196, 164, 10, C.gold); circle(230, 164, 10, C.gold);
// little plant on the windowsill
oRrect(716, 306, 48, 42, 8, C.red, 5);
for (const a of [-0.7, -0.25, 0.25, 0.7])
  oEllipse(740 + Math.sin(a) * 28, 286 - Math.cos(a) * 22, 11, 25, C.sack, a, 4);

// Counter + lower cabinets
oRrect(430, 700, 574, 44, 14, C.counter, 8);
line(430, 722, 1004, 722, 5, C.counterEdge);
oRrect(452, 744, 530, 190, 12, C.cabinet, 8);
line(628, 752, 628, 926, 8, C.cabinetDark);
line(806, 752, 806, 926, 8, C.cabinetDark);
for (const x of [606, 650, 784, 828]) circle(x, 790, 9, C.gold);

// Fridge hint far right behind counter is the window; add hanging pans left of window
line(560, 60, 560, 120, 7, C.ink); oCircle(560, 162, 44, C.raccoon, 6); circle(560, 162, 30, C.raccoonDark);
line(648, 60, 648, 104, 7, C.ink); oCircle(648, 140, 36, C.cookieDark, 6); circle(648, 140, 23, C.cookie);

// ---------------- DOG (left, big, standing proud) ----------------
// Tail wagging behind, with motion arcs
oCurve(196, 760, 84, 720, 66, 596, 52, C.dog, 7);
oEllipse(70, 584, 30, 44, C.dogLight, -0.4, 6);
curve(30, 500, 84, 462, 146, 484, 9, C.gold);
curve(14, 572, 58, 520, 124, 530, 9, C.gold);
// Hind legs / feet
oEllipse(268, 906, 86, 40, C.dog, 0, 7);
oEllipse(440, 906, 86, 40, C.dog, 0, 7);
for (const fx of [232, 268, 404, 440]) line(fx, 884, fx, 910, 6, C.dogDark);
// Body: big puffed chest
oEllipse(352, 660, 168, 238, C.dog, 0.06, 8);
oEllipse(368, 700, 112, 168, C.dogLight, 0.05, 0);
// Far front leg reaching right, holding the jar steady (drawn before jar)
oCurve(470, 620, 560, 640, 618, 600, 62, C.dog, 7);

// Head
oEllipse(330, 372, 168, 150, C.dog, -0.05, 8);
// Floppy ears
oEllipse(186, 386, 52, 118, C.ear, 0.35, 7);
oEllipse(478, 368, 48, 104, C.ear, -0.3, 7);
oEllipse(196, 400, 26, 78, C.dogDark, 0.35, 0);
// Muzzle
oEllipse(368, 448, 108, 76, C.dogLight, 0, 6);
// Nose
oEllipse(428, 414, 42, 30, C.nose, 0.15, 5);
ellipse(414, 402, 13, 8, C.white, 0.4);
// Huge open grin, low on the muzzle so the collar stays clear of it
fill(258, 438, 482, 560, (x, y) => {
  const u = (x - 370) / 104, v = (y - 484) / 62;
  return u * u + v * v <= 1 && y > 456 + 30 * Math.cos(u * 1.15);
}, C.nose);
ellipse(366, 518, 62, 30, C.tongue, 0); // tongue inside grin
oEllipse(416, 548, 30, 48, C.tongue, 0.3, 5); // tongue flopping out
line(414, 514, 426, 574, 6, C.red);
// Teeth along the top of the grin
rrect(300, 464, 30, 26, 7, C.white); rrect(336, 470, 30, 26, 7, C.white);
curve(272, 462, 370, 506, 468, 452, 9, C.ink);
// Happy closed-arc eyes (dopey bliss), raised brows
curve(238, 356, 272, 322, 308, 354, 15, C.ink);
curve(392, 344, 424, 312, 458, 342, 15, C.ink);
curve(240, 308, 274, 288, 306, 304, 10, C.ear);
curve(394, 296, 426, 276, 456, 292, 10, C.ear);
// Rosy cheeks
ellipse(238, 446, 34, 22, C.tongue, 0.2);
ellipse(478, 430, 28, 18, C.tongue, -0.2);
// Too-small guard cap, tilted
oEllipse(322, 238, 118, 62, C.cap, -0.12, 7);
oEllipse(322, 252, 118, 40, C.capDark, -0.12, 0);
oEllipse(436, 272, 74, 24, C.capDark, 0.18, 6); // brim
oCircle(322, 196, 20, C.gold, 5); // cap button/badge, no letters
sparkle(322, 196, 12, C.cream);
// Collar + blank gold medallion, sitting below the grin on the chest
curve(232, 556, 336, 618, 452, 544, 30, C.red);
oCircle(344, 612, 34, C.gold, 6);
sparkle(344, 612, 17, C.cream);
// Near front paw up in a proud thumbs-up-ish wave toward raccoon
oCurve(486, 560, 566, 500, 592, 410, 60, C.dog, 7);
oEllipse(598, 392, 44, 52, C.dogLight, 0.2, 6);
for (const [x, y] of [[572, 352], [600, 342], [626, 356]] as [number, number][])
  oEllipse(x, y, 15, 26, C.dogLight, (x - 600) / 60, 5);

// ---------------- COOKIE JAR tipped on counter ----------------
// Jar body tilted, mouth toward raccoon, glass shine so it reads as a jar
oEllipse(640, 632, 88, 74, C.jar, -0.5, 7);
cookie(622, 618, 34, 0.4); cookie(668, 654, 30, 1.2); cookie(602, 660, 26, 2.1);
curve(580, 586, 560, 632, 584, 678, 13, C.white); // glass highlight
// Jar neck + rim / opening
oEllipse(712, 588, 36, 60, C.jarDark, -0.5, 6);
oEllipse(716, 586, 24, 46, C.cream, -0.5, 0);
oEllipse(718, 586, 14, 34, C.cookieDark, -0.5, 0);
cookie(726, 606, 22, 0.7); // one escaping the mouth
// Lid rolling beside it
oEllipse(560, 688, 44, 20, C.red, 0.3, 6);
oCircle(560, 676, 13, C.gold, 4);
// Cookies spilling across counter toward raccoon
cookie(742, 668, 30, 0.8); cookie(796, 690, 26, 1.7); cookie(700, 696, 24, 2.6);
cookie(852, 700, 22, 0.3);

// ---------------- RACCOON (right, on counter, delighted) ----------------
// Striped tail curling up behind
oCurve(918, 660, 992, 600, 976, 470, 58, C.raccoon, 7);
for (const [x, y, a] of [[978, 560, 0.2], [982, 505, 0.1], [968, 452, -0.2]] as [number, number, number][])
  ellipse(x, y, 34, 18, C.raccoonDark, a);
oEllipse(962, 438, 30, 36, C.raccoonLight, -0.3, 6);
// Body
oEllipse(852, 592, 104, 112, C.raccoon, 0.12, 8);
oEllipse(838, 622, 66, 78, C.raccoonLight, 0.1, 0);
// Feet on counter
oEllipse(788, 700, 44, 20, C.raccoonDark, 0, 5);
oEllipse(900, 702, 44, 20, C.raccoonDark, 0, 5);
// Sack stuffed with cookies, big and in front so the heist reads at a glance
poly([[730, 596], [838, 584], [862, 706], [712, 712]], C.ink);
poly([[739, 603], [831, 592], [852, 698], [722, 704]], C.sack);
curve(738, 612, 788, 632, 834, 604, 11, C.sackDark);
curve(760, 650, 788, 668, 818, 648, 8, C.sackDark);
cookie(764, 592, 28, 0.5); cookie(808, 586, 26, 1.4); cookie(788, 566, 22, 2.2);
// Arms: one grabbing a cookie from the spill, one hugging sack
oCurve(800, 560, 756, 600, 742, 646, 40, C.raccoon, 6);
oCircle(740, 656, 24, C.raccoonDark, 5);
cookie(728, 640, 27, 0.9);
oCurve(892, 566, 862, 620, 826, 640, 40, C.raccoon, 6);
oCircle(820, 642, 23, C.raccoonDark, 5);
// Head
oEllipse(856, 424, 102, 90, C.raccoon, 0.05, 8);
// Pointy ears
poly([[782, 372], [768, 292], [836, 336]], C.ink);
poly([[788, 362], [780, 308], [828, 340]], C.raccoon);
poly([[796, 348], [792, 322], [818, 342]], C.tongue);
poly([[908, 348], [952, 282], [964, 368]], C.ink);
poly([[912, 350], [946, 300], [954, 360]], C.raccoon);
poly([[924, 344], [942, 316], [946, 352]], C.tongue);
// Pale face + mask band
oEllipse(856, 448, 78, 62, C.raccoonLight, 0, 0);
oEllipse(856, 420, 88, 40, C.mask, -0.04, 0);
// Gleeful eyes inside mask
circle(820, 418, 17, C.white); circle(892, 414, 17, C.white);
circle(814, 422, 9, C.ink); circle(886, 418, 9, C.ink); // glancing at cookies
circle(817, 416, 3.5, C.white); circle(889, 412, 3.5, C.white);
// Muzzle, nose, sneaky grin with fang
oEllipse(848, 478, 48, 34, C.white, 0, 4);
oEllipse(848, 462, 18, 13, C.nose, 0, 4);
curve(806, 492, 848, 524, 896, 486, 11, C.ink);
poly([[876, 500], [892, 496], [884, 522]], C.white);
ellipse(786, 472, 22, 14, C.tongue, 0.2);
ellipse(922, 462, 20, 13, C.tongue, -0.2);

// Joy marks: hearts + sparkles between them (wordless delight)
heart(612, 300, 26, C.tongue);
heart(676, 226, 19, C.red);
sparkle(556, 214, 22, C.gold);
sparkle(650, 392, 18, C.gold);
sparkle(500, 300, 15, C.cream);
// Crumbs on counter + floor
for (const [x, y] of [[660, 700], [770, 706], [820, 696], [600, 700], [470, 952], [560, 968], [700, 950]] as [number, number][])
  circle(x, y, 6, C.cookieDark);

// ---------------- downscale + PNG encode ----------------
const out = new Uint8Array(W * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let s = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          s += buf[((y * SS + dy) * CW + x * SS + dx) * 3 + ch];
      out[(y * W + x) * 3 + ch] = Math.round(s / (SS * SS));
    }
  }
}

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length);
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i);
  body.set(data, 4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));
  const all = new Uint8Array(4 + body.length + 4);
  all.set(len, 0); all.set(body, 4); all.set(crc, 4 + body.length);
  return all;
}
const ihdr = new Uint8Array(13);
const dv = new DataView(ihdr.buffer);
dv.setUint32(0, W); dv.setUint32(4, H);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolor
const raw = new Uint8Array(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter: none
  raw.set(out.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${W}x${H}, ${png.length} bytes)`);
