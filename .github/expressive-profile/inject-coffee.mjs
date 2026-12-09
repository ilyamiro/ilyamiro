#!/usr/bin/env node
/**
 * Injects a Material-minimalist animated pour-over coffee kettle & double-walled
 * glass cup scene into the left half of Expressive Profile hero SVGs (dark & light),
 * and strips any legacy snake or previous coffee injection cleanly (idempotent).
 *
 * Choreography (14.0s seamless loop):
 *   0.00 - 0.60s : Rest & warm-up ready (LED & subtle warmth bar glow on electric base)
 *   0.60 - 2.10s : Kettle smoothly lifts off base, glides right, and tilts to pour
 *   2.10 - 2.34s : Glossy parabolic coffee stream launches from spout tip into cup
 *   2.34 - 5.60s : Smooth pour & fill (0% -> 84%) with crema foam, meniscus & ripples
 *   5.60 - 6.06s : Stream thins, pinches off into a final glossy teardrop + ripple
 *   6.06 - 7.45s : Kettle tilts back, glides left, and settles softly onto base
 *   7.45 - 10.10s: Full warm cup radiates cozy glow & caustic with curling rising vapor
 *  10.10 - 13.10s: Coffee gradually and smoothly empties (84% -> 0%) as vapor dissipates
 *  13.10 - 14.00s: Clean serene rest beat before looping seamlessly
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'assets');

// ============================================================================
// 1. Timeline & Math Helpers
// ============================================================================
const LOOP_DUR = 14.0;
const NUM_SAMPLES = 140; // 10 Hz dense keyframes -> <0.04px chord error with linear SMIL

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const smootherstep = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
function easeEmphasized(t) {
  const c = clamp(t, 0, 1);
  return c < 0.5
    ? 4 * c * c * c
    : 1 - Math.pow(-2 * c + 2, 3) / 2;
}
function easeOutCubic(t) {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}
function easeInQuad(t) {
  const c = clamp(t, 0, 1);
  return c * c;
}
function seg(t, t0, t1) {
  if (t1 <= t0) return t >= t1 ? 1 : 0;
  return clamp((t - t0) / (t1 - t0), 0, 1);
}
function fmt(n) {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
}
function fmt2(n) {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}
function fmt4(n) {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? '0' : String(r);
}

function compressTrack(times, values) {
  const outT = [];
  const outV = [];
  const n = times.length;
  for (let i = 0; i < n; i++) {
    const keep =
      i === 0 ||
      i === n - 1 ||
      values[i] !== values[i - 1] ||
      values[i] !== values[i + 1];
    if (keep) {
      outT.push(fmt4(times[i]));
      outV.push(values[i]);
    }
  }
  return { keyTimes: outT.join(';'), values: outV.join(';') };
}

function animAttr(attr, times, values, dur = LOOP_DUR) {
  const tr = compressTrack(times, values);
  return `<animate attributeName="${attr}" values="${tr.values}" keyTimes="${tr.keyTimes}" dur="${dur}s" repeatCount="indefinite"/>`;
}

function animTransform(type, times, values, dur = LOOP_DUR) {
  const tr = compressTrack(times, values);
  return `<animateTransform attributeName="transform" type="${type}" values="${tr.values}" keyTimes="${tr.keyTimes}" dur="${dur}s" repeatCount="indefinite"/>`;
}

// ============================================================================
// 2. Scene Constants & Cup / Kettle Geometry
// ============================================================================
// Table ground line: y = 176
// Electric base centered at x = 108, top pad at y = 166
const KETTLE_REST_X = 108;
const KETTLE_REST_Y = 133; // kettle bottom at local y = +33 -> world y = 166
const KETTLE_POUR_X = 154;
const KETTLE_POUR_Y = 76;  // generous ~20px top clearance above tilted handle

// Spout exit point tucked 0.8px inside the beveled lip for a seamless stream join
const SPOUT_LOCAL_X = 64.6;
const SPOUT_LOCAL_Y = -36.8;

// Double-walled glass cup centered at x = 254, sitting on saucer at y = 171.5
const CUP_X = 254;
const CUP_FILL_EMPTY_Y = 164.2;
const CUP_FILL_FULL_Y = 124.5;

// Exact horizontal half-width of the inner glass chamber at any y in [114, 164]
function innerChamberRx(y) {
  if (y <= 151) {
    const u = clamp((y - 114) / (151 - 114), 0, 1);
    return lerp(27.5, 24.5, u);
  }
  if (y >= 164) return 4.0;
  const dy = y - 151;
  const r = 13.0;
  return 11.5 + Math.sqrt(Math.max(0, r * r - dy * dy));
}

// ============================================================================
// 3. Analytical Kinematics for Every Frame t in [0, LOOP_DUR]
// ============================================================================
function evalKettle(t) {
  let kx = KETTLE_REST_X;
  let ky = KETTLE_REST_Y;
  let deg = 0;

  if (t >= 0.60 && t < 2.10) {
    const u = seg(t, 0.60, 2.10);
    const ePos = easeEmphasized(u);
    const eLift = smoothstep(clamp(u * 1.14, 0, 1));
    const eTilt = smootherstep(seg(u, 0.22, 1.0));
    kx = lerp(KETTLE_REST_X, KETTLE_POUR_X, ePos);
    ky = lerp(KETTLE_REST_Y, KETTLE_POUR_Y, eLift) - Math.sin(u * Math.PI) * 5.5;
    deg = lerp(0, 44.5, eTilt);
  } else if (t >= 2.10 && t < 5.60) {
    const u = seg(t, 2.10, 5.60);
    kx = KETTLE_POUR_X + Math.sin(u * Math.PI) * 1.5;
    ky = KETTLE_POUR_Y - Math.sin(u * Math.PI) * 2.0;
    deg = 44.5 + smoothstep(u) * 4.5;
  } else if (t >= 5.60 && t < 6.05) {
    const u = seg(t, 5.60, 6.05);
    const e = smoothstep(u);
    kx = lerp(KETTLE_POUR_X, KETTLE_POUR_X - 4.5, e);
    ky = lerp(KETTLE_POUR_Y, KETTLE_POUR_Y + 2.5, e);
    deg = lerp(49.0, 35.0, e);
  } else if (t >= 6.05 && t < 7.45) {
    const u = seg(t, 6.05, 7.45);
    const ePos = easeEmphasized(u);
    const eTilt = smootherstep(seg(u, 0.0, 0.78));
    kx = lerp(KETTLE_POUR_X - 4.5, KETTLE_REST_X, ePos);
    ky = lerp(KETTLE_POUR_Y + 2.5, KETTLE_REST_Y, ePos) - Math.sin(u * Math.PI) * 4.5;
    deg = lerp(35.0, 0, eTilt);
  }

  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const spoutX = kx + SPOUT_LOCAL_X * c - SPOUT_LOCAL_Y * s;
  const spoutY = ky + SPOUT_LOCAL_X * s + SPOUT_LOCAL_Y * c;

  const lift = clamp((KETTLE_REST_Y - ky) / (KETTLE_REST_Y - KETTLE_POUR_Y), 0, 1);

  return { kx, ky, deg, spoutX, spoutY, lift };
}

function evalFill(t) {
  if (t < 2.28) return 0;
  if (t < 5.75) return smootherstep(seg(t, 2.28, 5.75));
  if (t < 10.10) return 1;
  if (t < 13.10) return 1 - smootherstep(seg(t, 10.10, 13.10));
  return 0;
}

function evalHeat(t) {
  if (t < 3.00) return 0;
  if (t < 5.40) return smoothstep(seg(t, 3.00, 5.40)) * 0.90;
  if (t < 6.40) return lerp(0.90, 1.0, smoothstep(seg(t, 5.40, 6.40)));
  if (t < 10.25) return 1.0;
  if (t < 12.65) return 1 - smoothstep(seg(t, 10.25, 12.65));
  return 0;
}

// ============================================================================
// 4. Parabolic Pouring Stream Path Builder (Fixed-Topology Filled Ribbon)
// ============================================================================
function buildStreamPaths(t, kettle, fill) {
  const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);
  const targetX = CUP_X - 1.2;

  let topFrac = 0;
  let botFrac = 0;
  let widthScale = 0;
  let opacity = 0;

  if (t >= 2.10 && t < 2.33) {
    const u = seg(t, 2.10, 2.33);
    topFrac = 0;
    botFrac = easeOutCubic(u);
    widthScale = 0.68 + 0.32 * smoothstep(u);
    opacity = smoothstep(clamp(u * 3.2, 0, 1));
  } else if (t >= 2.33 && t < 5.60) {
    topFrac = 0;
    botFrac = 1;
    const tail = seg(t, 5.10, 5.60);
    widthScale = lerp(1.0, 0.72, smoothstep(tail));
    opacity = 1;
  } else if (t >= 5.60 && t < 5.88) {
    const u = seg(t, 5.60, 5.88);
    topFrac = easeInQuad(u);
    botFrac = 1;
    widthScale = lerp(0.72, 0.22, smoothstep(u));
    opacity = 1 - smoothstep(seg(u, 0.72, 1.0));
  }

  const p0x = kettle.spoutX;
  const p0y = kettle.spoutY;
  const p2x = targetX;
  const p2y = surfaceY + 1.8;

  const dx = Math.max(8, p2x - p0x);
  const p1x = p0x + dx * 0.72;
  const p1y = p0y + Math.max(3.5, (p2y - p0y) * 0.14);

  const evalQ = (s) => {
    const im = 1 - s;
    return [
      im * im * p0x + 2 * im * s * p1x + s * s * p2x,
      im * im * p0y + 2 * im * s * p1y + s * s * p2y,
    ];
  };
  const evalTan = (s) => {
    const tx = 2 * (1 - s) * (p1x - p0x) + 2 * s * (p2x - p1x);
    const ty = 2 * (1 - s) * (p1y - p0y) + 2 * s * (p2y - p1y);
    const len = Math.hypot(tx, ty) || 1;
    return [tx / len, ty / len];
  };

  if (opacity <= 0.001 || botFrac - topFrac <= 0.02) {
    const x = fmt(p0x);
    const y = fmt(p0y);
    return {
      bodyD: `M${x} ${y}Q${x} ${y} ${x} ${y}L${x} ${y}Q${x} ${y} ${x} ${y}Z`,
      hiD: `M${x} ${y}Q${x} ${y} ${x} ${y}`,
      opacity: 0,
    };
  }

  const s0 = topFrac;
  const s1 = botFrac;
  const sm = (s0 + s1) * 0.5;
  const [aX, aY] = evalQ(s0);
  const [mX, mY] = evalQ(sm);
  const [bX, bY] = evalQ(s1);

  const [t0x, t0y] = evalTan(s0);
  const [tmx, tmy] = evalTan(sm);
  const [t1x, t1y] = evalTan(s1);

  const n0x = -t0y, n0y = t0x;
  const nmx = -tmy, nmy = tmx;
  const n1x = -t1y, n1y = t1x;

  const pulse = 1 + 0.055 * Math.sin(t * 16.0);
  const r0 = 2.05 * widthScale * pulse;
  const rm = 1.45 * widthScale;
  const r1 = 1.15 * widthScale * (1 - 0.045 * Math.sin(t * 16.0));

  const l0x = aX + n0x * r0, l0y = aY + n0y * r0;
  const lmx = mX + nmx * rm, lmy = mY + nmy * rm;
  const l1x = bX + n1x * r1, l1y = bY + n1y * r1;
  const lcx = 2 * lmx - 0.5 * (l0x + l1x);
  const lcy = 2 * lmy - 0.5 * (l0y + l1y);

  const r0x = aX - n0x * r0, r0y = aY - n0y * r0;
  const rmx = mX - nmx * rm, rmy = mY - nmy * rm;
  const r1x = bX - n1x * r1, r1y = bY - n1y * r1;
  const rcx = 2 * rmx - 0.5 * (r0x + r1x);
  const rcy = 2 * rmy - 0.5 * (r0y + r1y);

  const h0x = aX + n0x * (r0 * 0.35), h0y = aY + n0y * (r0 * 0.35);
  const hmx = mX + nmx * (rm * 0.35), hmy = mY + nmy * (rm * 0.35);
  const h1x = bX + n1x * (r1 * 0.35), h1y = bY + n1y * (r1 * 0.35);
  const hcx = 2 * hmx - 0.5 * (h0x + h1x);
  const hcy = 2 * hmy - 0.5 * (h0y + h1y);

  return {
    bodyD:
      `M${fmt(l0x)} ${fmt(l0y)}` +
      `Q${fmt(lcx)} ${fmt(lcy)} ${fmt(l1x)} ${fmt(l1y)}` +
      `L${fmt(r1x)} ${fmt(r1y)}` +
      `Q${fmt(rcx)} ${fmt(rcy)} ${fmt(r0x)} ${fmt(r0y)}Z`,
    hiD: `M${fmt(h0x)} ${fmt(h0y)}Q${fmt(hcx)} ${fmt(hcy)} ${fmt(h1x)} ${fmt(h1y)}`,
    opacity,
  };
}

// ============================================================================
// 5. Coffee Liquid Body Wave & Velvety Crema Collar Band (Inside #cf-chamber)
// ============================================================================
function buildLiquidWavePaths(t, fill) {
  const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);

  let amp = 0;
  if (t >= 2.25 && t < 6.65) {
    const inEnv = smoothstep(seg(t, 2.25, 2.75));
    const outEnv = 1 - smoothstep(seg(t, 5.75, 6.65));
    amp = 1.85 * inEnv * outEnv;
  } else if (t >= 10.10 && t < 13.10) {
    const env = Math.sin(seg(t, 10.10, 13.10) * Math.PI);
    amp = 0.65 * env;
  }

  const phase = t * 5.2;
  const xL = CUP_X - 31;
  const xM = CUP_X;
  const xR = CUP_X + 31;
  const yL = surfaceY + Math.sin(phase) * amp;
  const yC1 = surfaceY - Math.cos(phase * 1.1) * amp * 1.25;
  const yM = surfaceY + Math.sin(phase + 1.8) * amp * 0.7;
  const yC2 = surfaceY + Math.cos(phase * 1.1) * amp * 1.25;
  const yR = surfaceY - Math.sin(phase) * amp;

  const bodyD =
    `M${fmt(xL)} ${fmt(yL)}` +
    `Q${fmt(CUP_X - 15.5)} ${fmt(yC1)} ${fmt(xM)} ${fmt(yM)}` +
    `Q${fmt(CUP_X + 15.5)} ${fmt(yC2)} ${fmt(xR)} ${fmt(yR)}` +
    `L${fmt(xR)} 168L${fmt(xL)} 168Z`;

  // Velvety 4.5px golden-caramel crema foam band hugging just below the meniscus
  const bandH = lerp(1.5, 4.8, smoothstep(seg(fill, 0.08, 0.55)));
  const cremaBandD =
    `M${fmt(xL)} ${fmt(yL)}` +
    `Q${fmt(CUP_X - 15.5)} ${fmt(yC1)} ${fmt(xM)} ${fmt(yM)}` +
    `Q${fmt(CUP_X + 15.5)} ${fmt(yC2)} ${fmt(xR)} ${fmt(yR)}` +
    `L${fmt(xR)} ${fmt(yR + bandH)}` +
    `Q${fmt(CUP_X + 15.5)} ${fmt(yC2 + bandH + 1.4)} ${fmt(xM)} ${fmt(yM + bandH + 1.8)}` +
    `Q${fmt(CUP_X - 15.5)} ${fmt(yC1 + bandH + 1.4)} ${fmt(xL)} ${fmt(yL + bandH)}Z`;

  return { bodyD, cremaBandD };
}

// ============================================================================
// 6. Silky Curling Organic Vapor Ribbons (4 Staggered Graceful S-Plumes)
// ============================================================================
// Uses userSpaceOnUse vertical fade gradient so roots & tails dissolve ethereally!
const VAPOR_STRANDS = [
  { xBase: CUP_X - 12, driftX: -9.5, riseH: 76, sway: 10.5, cycles: 4, phase: 0.00, w: 2.3, opScale: 0.86 },
  { xBase: CUP_X - 1,  driftX: -2.0, riseH: 88, sway: 12.2, cycles: 3, phase: 0.36, w: 2.8, opScale: 1.00 },
  { xBase: CUP_X + 9,  driftX:  8.5, riseH: 80, sway: 10.8, cycles: 4, phase: 0.68, w: 2.4, opScale: 0.90 },
  { xBase: CUP_X + 2,  driftX:  4.5, riseH: 70, sway:  9.2, cycles: 5, phase: 0.18, w: 1.9, opScale: 0.72 },
];

function buildVaporFrame(strand, t, surfaceY, heat) {
  // Seamless loop: integer number of cycles across LOOP_DUR
  const u = ((t / LOOP_DUR) * strand.cycles + strand.phase) % 1;

  // Drift smoothly upward from right above the hot coffee surface
  const baseY = Math.min(surfaceY - 2, 126);
  const span = 42 + u * 26;
  const yStart = baseY - u * (strand.riseH - span * 0.48);
  const yEnd = yStart - span;

  // Gentle birth & ethereal dissipation envelope with strict zero-opacity wrap dead-zone
  // (u < 0.08 and u > 0.92 stay strictly 0 across >=2 keyframes so path reset is 100% invisible)
  const lifeOp = smoothstep(seg(u, 0.08, 0.28)) * (1 - smoothstep(seg(u, 0.60, 0.92)));
  const topSafe = smoothstep(seg(yEnd, 12, 32));
  const opacity = heat * strand.opScale * lifeOp * topSafe;

  // Graceful billowing double-inflection S-curl (2 chained cubic Beziers for lush curls!)
  const ang = (t / LOOP_DUR) * Math.PI * 2 * strand.cycles + strand.phase * Math.PI * 2;
  const amp = strand.sway * (0.48 + 0.78 * u);

  // Horizontal gentle spread as vapor ascends
  const x0 = strand.xBase + Math.sin(ang) * (amp * 0.25);
  const y0 = yStart;

  const xMid = strand.xBase + strand.driftX * 0.42 + Math.sin(ang + 1.9) * (amp * 0.72);
  const yMid = lerp(yStart, yEnd, 0.50);

  const xEnd = strand.xBase + strand.driftX * (0.75 + 0.35 * u) - Math.sin(ang + 1.1) * (amp * 0.85);
  const yEndClamped = yEnd;

  // Control points form an expressive, silky S-wave curl
  const c1x = x0 + Math.cos(ang) * (amp * 0.85);
  const c1y = lerp(y0, yMid, 0.42);
  const c2x = xMid - Math.cos(ang + 0.8) * (amp * 0.95);
  const c2y = lerp(y0, yMid, 0.72);

  // C1-smooth reflection across midpoint into second curl
  const c3x = 2 * xMid - c2x;
  const c3y = 2 * yMid - c2y;
  const c4x = xEnd + Math.cos(ang + 1.5) * (amp * 0.80);
  const c4y = lerp(yMid, yEndClamped, 0.68);

  const d =
    `M${fmt(x0)} ${fmt(y0)}` +
    `C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(xMid)} ${fmt(yMid)}` +
    `C${fmt(c3x)} ${fmt(c3y)} ${fmt(c4x)} ${fmt(c4y)} ${fmt(xEnd)} ${fmt(yEndClamped)}`;

  return { d, opacity };
}

// ============================================================================
// 7. Theme Palettes (Harmonized with Expressive Profile Material 3 Vibrant)
// ============================================================================
const THEMES = {
  dark: {
    stageHalo: '#5a00c6',
    stageHaloOp: '0.11',
    tableLine: '#d2bbff',
    tableLineOp: '0.17',
    shadow: '#0c0814',
    shadowOp: '0.54',

    baseTop: '#3c344b',
    baseBot: '#272233',
    basePad: '#1c1826',
    baseStroke: '#d2bbff',
    baseStrokeOp: '0.20',
    baseDial: '#4f4663',
    ledWarm: '#f6b97a',
    ledIdle: '#a887eb',

    kettleLight: '#4c4360',
    kettleMid: '#373046',
    kettleDark: '#262133',
    kettleRim: '#d2bbff',
    kettleRimOp: '0.26',
    kettleRightRim: '#e8dfee',
    kettleRightRimOp: '0.16',
    kettleHi: '#f3eaff',
    kettleHiOp: '0.20',
    kettleTrim: '#d49d6a',
    kettleTrimOp: '0.76',

    spoutLight: '#4e4564',
    spoutDark: '#2b2538',
    spoutHi: '#f3eaff',
    spoutHiOp: '0.35',

    handleMain: '#2d273b',
    handleEdge: '#544a6b',
    woodLight: '#d99f6e',
    woodMid: '#a86c40',
    woodDark: '#6e4223',

    saucerTop: '#3f3652',
    saucerBot: '#292336',
    saucerRim: '#d2bbff',
    saucerRimOp: '0.26',

    glassFillTop: '#efe7fa',
    glassFillBot: '#cbb9eb',
    glassFillOp: '0.10',
    glassStroke: '#e2d4f9',
    glassStrokeOp: '0.44',
    glassInnerStroke: '#d2bbff',
    glassInnerOp: '0.25',
    glassHi: '#ffffff',
    glassHiOp: '0.32',
    glassHandleStroke: '#e6daf8',
    glassHandleOp: '0.24',

    coffeeTop: '#753d22',
    coffeeMid: '#4b2313',
    coffeeBot: '#231009',
    cremaBandTop: '#d6975c',
    cremaBandBot: '#7d4122',
    cremaRim: '#e6aa6e',
    cremaMid: '#a86134',
    cremaCenter: '#572a16',
    streamTop: '#98522d',
    streamBot: '#4c2313',
    streamHi: '#f5c998',
    ripple: '#f4ca98',
    warmGlow: '#e89b54',
    warmGlowOp: '0.17',
    causticOp: '0.26',

    vaporSoft: '#f5ebff',
    vaporCore: '#fff3e6',
    vaporOp: '0.52',
  },
  light: {
    stageHalo: '#d9c2ff',
    stageHaloOp: '0.38',
    tableLine: '#523f5f',
    tableLineOp: '0.18',
    shadow: '#36264a',
    shadowOp: '0.20',

    baseTop: '#423854',
    baseBot: '#2a2338',
    basePad: '#1e1929',
    baseStroke: '#7706ff',
    baseStrokeOp: '0.20',
    baseDial: '#584c70',
    ledWarm: '#f5a553',
    ledIdle: '#a87bff',

    kettleLight: '#4b4161',
    kettleMid: '#332b44',
    kettleDark: '#211b2e',
    kettleRim: '#ffffff',
    kettleRimOp: '0.22',
    kettleRightRim: '#d2bbff',
    kettleRightRimOp: '0.22',
    kettleHi: '#ffffff',
    kettleHiOp: '0.24',
    kettleTrim: '#cf9259',
    kettleTrimOp: '0.84',

    spoutLight: '#4a405f',
    spoutDark: '#262033',
    spoutHi: '#ffffff',
    spoutHiOp: '0.36',

    handleMain: '#282136',
    handleEdge: '#52466b',
    woodLight: '#d49560',
    woodMid: '#9e6236',
    woodDark: '#63391c',

    saucerTop: '#e6d7fa',
    saucerBot: '#d3bcf2',
    saucerRim: '#7706ff',
    saucerRimOp: '0.24',

    glassFillTop: '#ffffff',
    glassFillBot: '#e5d6fa',
    glassFillOp: '0.52',
    glassStroke: '#574469',
    glassStrokeOp: '0.40',
    glassInnerStroke: '#6d5782',
    glassInnerOp: '0.28',
    glassHi: '#ffffff',
    glassHiOp: '0.84',
    glassHandleStroke: '#ffffff',
    glassHandleOp: '0.64',

    coffeeTop: '#854524',
    coffeeMid: '#562916',
    coffeeBot: '#2e140b',
    cremaBandTop: '#da985b',
    cremaBandBot: '#874623',
    cremaRim: '#e6a666',
    cremaMid: '#ab6133',
    cremaCenter: '#5c2c16',
    streamTop: '#98522d',
    streamBot: '#542715',
    streamHi: '#f7cc9c',
    ripple: '#f6cca0',
    warmGlow: '#e38c42',
    warmGlowOp: '0.18',
    causticOp: '0.24',

    vaporSoft: '#7b6189',
    vaporCore: '#9c7765',
    vaporOp: '0.40',
  },
};

// ============================================================================
// 8. Build Complete SVG Markup for Theme
// ============================================================================
function buildCoffeeScene(themeName) {
  const th = THEMES[themeName];

  const times = [];
  const kettlePosVals = [];
  const kettleRotVals = [];
  const baseShadowRx = [];
  const baseShadowOp = [];
  const ledOpVals = [];

  const streamBodyDs = [];
  const streamHiDs = [];
  const streamOps = [];

  const dropTxVals = [];
  const dropOpVals = [];

  const liquidWaveDs = [];
  const cremaBandDs = [];
  const liquidOps = [];

  const cremaCyVals = [];
  const cremaRxVals = [];
  const cremaRyVals = [];
  const cremaOps = [];
  const cremaRimOps = [];

  const rip1Rx = [], rip1Ry = [], rip1Cy = [], rip1Op = [];
  const rip2Rx = [], rip2Ry = [], rip2Cy = [], rip2Op = [];
  const warmGlowOps = [];
  const causticOps = [];

  const vaporTracks = VAPOR_STRANDS.map(() => ({ ds: [], ops: [] }));

  for (let i = 0; i <= NUM_SAMPLES; i++) {
    const u = i / NUM_SAMPLES;
    const t = u * LOOP_DUR;
    times.push(u);

    const k = evalKettle(t);
    const fill = evalFill(t);
    const heat = evalHeat(t);
    const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);

    kettlePosVals.push(`${fmt(k.kx)} ${fmt(k.ky)}`);
    kettleRotVals.push(fmt(k.deg));

    baseShadowRx.push(fmt(lerp(31.5, 16.0, k.lift)));
    baseShadowOp.push(fmt2(lerp(0.42, 0.05, k.lift)));

    // LED warm-up indicator pulse
    let ledOp = 0.42;
    if (t < 0.75) {
      ledOp = lerp(0.42, 1.0, smoothstep(seg(t, 0.04, 0.52)));
    } else if (t < 6.50) {
      ledOp = 0.85 + 0.15 * Math.sin(t * 5.0);
    } else if (t < 7.60) {
      ledOp = lerp(0.85, 0.42, smoothstep(seg(t, 6.50, 7.60)));
    }
    ledOpVals.push(fmt2(ledOp));

    // Parabolic pouring stream
    const st = buildStreamPaths(t, k, fill);
    streamBodyDs.push(st.bodyD);
    streamHiDs.push(st.hiD);
    streamOps.push(fmt2(st.opacity));

    // Final pinch-off glossy teardrop (falls 5.76s -> 6.04s)
    if (t >= 5.76 && t <= 6.06) {
      const du = seg(t, 5.76, 6.04);
      const dropX = lerp(k.spoutX + 4.5, CUP_X - 1.2, du);
      const dropY = lerp(k.spoutY + 4.0, surfaceY, du * du);
      const dropOp = smoothstep(seg(du, 0, 0.18)) * (1 - smoothstep(seg(du, 0.85, 1.0)));
      dropTxVals.push(`${fmt(dropX)} ${fmt(dropY)}`);
      dropOpVals.push(fmt2(dropOp));
    } else {
      dropTxVals.push(`${fmt(CUP_X - 1.2)} ${fmt(CUP_FILL_FULL_Y)}`);
      dropOpVals.push('0');
    }

    // Coffee liquid body & velvety crema foam band
    const waves = buildLiquidWavePaths(t, fill);
    liquidWaveDs.push(waves.bodyD);
    cremaBandDs.push(waves.cremaBandD);
    const liqOp = smoothstep(seg(fill, 0.0, 0.04));
    liquidOps.push(fmt2(liqOp));

    const rx = innerChamberRx(surfaceY) - 0.6;
    const ry = Math.min(4.9, rx * 0.205);
    cremaCyVals.push(fmt(surfaceY));
    cremaRxVals.push(fmt(rx));
    cremaRyVals.push(fmt(ry));
    cremaOps.push(fmt2(liqOp));
    // Soften bright crema foam rim smoothly as cup drains near bottom
    const rimOp = liqOp * 0.60 * smoothstep(seg(fill, 0.04, 0.30));
    cremaRimOps.push(fmt2(rimOp));

    // Concentric pour-impact ripples (during pour + final teardrop splash!)
    // Strict zero-opacity dead-zone at phase < 0.16 and > 0.84 prevents wrap shrink-back
    const evalRipple = (offset) => {
      let active = 0;
      let phase = 0;
      if (t >= 2.32 && t <= 5.88) {
        const env = smoothstep(seg(t, 2.32, 2.58)) * (1 - smoothstep(seg(t, 5.62, 5.88)));
        phase = ((t - 2.32) * 1.15 + offset) % 1;
        active = env;
      } else if (t >= 6.00 && t <= 6.72 && offset === 0) {
        phase = seg(t, 6.00, 6.72);
        active = 0.88;
      }
      const uRip = seg(phase, 0.16, 0.84);
      const rRx = lerp(2.2, Math.min(rx - 2, 19.0), easeOutCubic(uRip));
      const rRy = rRx * 0.22;
      const inWindow = phase > 0.16 && phase < 0.84;
      const rOp = inWindow ? active * Math.sin(uRip * Math.PI) * (1 - uRip * 0.45) * 0.78 : 0;
      return [fmt(rRx), fmt(rRy), fmt(surfaceY), fmt2(rOp)];
    };
    const r1 = evalRipple(0);
    const r2 = evalRipple(0.5);
    rip1Rx.push(r1[0]); rip1Ry.push(r1[1]); rip1Cy.push(r1[2]); rip1Op.push(r1[3]);
    rip2Rx.push(r2[0]); rip2Ry.push(r2[1]); rip2Cy.push(r2[2]); rip2Op.push(r2[3]);

    // Warm ambient glow & subtle amber glass caustic cast onto saucer
    const glowBreath = 0.90 + 0.10 * Math.sin(t * 2.2);
    warmGlowOps.push(fmt2(heat * parseFloat(th.warmGlowOp) * glowBreath));
    causticOps.push(fmt2(smoothstep(seg(fill, 0.08, 0.55)) * parseFloat(th.causticOp) * glowBreath));

    // 4 staggered curling vapor ribbons
    for (let sIdx = 0; sIdx < VAPOR_STRANDS.length; sIdx++) {
      const vf = buildVaporFrame(VAPOR_STRANDS[sIdx], t, surfaceY, heat);
      vaporTracks[sIdx].ds.push(vf.d);
      vaporTracks[sIdx].ops.push(fmt2(vf.opacity));
    }
  }

  // <defs> including userSpaceOnUse vertical fade gradients for ethereal vapor tails!
  const defs = `<!--coffee-defs-start--><defs>
    <radialGradient id="cf-stage-halo" cx="50%" cy="52%" r="50%">
      <stop offset="0%" stop-color="${th.stageHalo}" stop-opacity="${th.stageHaloOp}"/>
      <stop offset="100%" stop-color="${th.stageHalo}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="cf-table-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${th.tableLine}" stop-opacity="0"/>
      <stop offset="16%" stop-color="${th.tableLine}" stop-opacity="${th.tableLineOp}"/>
      <stop offset="84%" stop-color="${th.tableLine}" stop-opacity="${th.tableLineOp}"/>
      <stop offset="100%" stop-color="${th.tableLine}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="cf-warm-glow" cx="50%" cy="55%" r="50%">
      <stop offset="0%" stop-color="${th.warmGlow}" stop-opacity="1"/>
      <stop offset="55%" stop-color="${th.warmGlow}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${th.warmGlow}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="cf-base-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${th.baseTop}"/>
      <stop offset="100%" stop-color="${th.baseBot}"/>
    </linearGradient>
    <linearGradient id="cf-kettle-body" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${th.kettleMid}"/>
      <stop offset="24%" stop-color="${th.kettleLight}"/>
      <stop offset="58%" stop-color="${th.kettleMid}"/>
      <stop offset="90%" stop-color="${th.kettleDark}"/>
      <stop offset="100%" stop-color="${th.kettleLight}"/>
    </linearGradient>
    <linearGradient id="cf-spout-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${th.spoutLight}"/>
      <stop offset="100%" stop-color="${th.spoutDark}"/>
    </linearGradient>
    <linearGradient id="cf-wood-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${th.woodMid}"/>
      <stop offset="32%" stop-color="${th.woodLight}"/>
      <stop offset="76%" stop-color="${th.woodMid}"/>
      <stop offset="100%" stop-color="${th.woodDark}"/>
    </linearGradient>
    <linearGradient id="cf-saucer-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${th.saucerTop}"/>
      <stop offset="100%" stop-color="${th.saucerBot}"/>
    </linearGradient>
    <linearGradient id="cf-glass-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${th.glassFillTop}" stop-opacity="${th.glassFillOp}"/>
      <stop offset="50%" stop-color="${th.glassFillBot}" stop-opacity="${fmt2(parseFloat(th.glassFillOp) * 0.45)}"/>
      <stop offset="100%" stop-color="${th.glassFillTop}" stop-opacity="${fmt2(parseFloat(th.glassFillOp) * 0.85)}"/>
    </linearGradient>
    <linearGradient id="cf-coffee-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${th.coffeeTop}"/>
      <stop offset="44%" stop-color="${th.coffeeMid}"/>
      <stop offset="100%" stop-color="${th.coffeeBot}"/>
    </linearGradient>
    <linearGradient id="cf-crema-band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${th.cremaBandTop}" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="${th.cremaBandBot}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="cf-crema-grad" cx="48%" cy="46%" r="54%">
      <stop offset="0%" stop-color="${th.cremaCenter}"/>
      <stop offset="62%" stop-color="${th.cremaMid}"/>
      <stop offset="92%" stop-color="${th.cremaRim}"/>
      <stop offset="100%" stop-color="${th.cremaMid}"/>
    </radialGradient>
    <linearGradient id="cf-stream-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${th.streamTop}"/>
      <stop offset="100%" stop-color="${th.streamBot}"/>
    </linearGradient>
    <linearGradient id="cf-vapor-soft-grad" gradientUnits="userSpaceOnUse" x1="0" y1="124" x2="0" y2="24">
      <stop offset="0%" stop-color="${th.vaporSoft}" stop-opacity="0"/>
      <stop offset="22%" stop-color="${th.vaporSoft}" stop-opacity="0.85"/>
      <stop offset="65%" stop-color="${th.vaporSoft}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${th.vaporSoft}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cf-vapor-core-grad" gradientUnits="userSpaceOnUse" x1="0" y1="124" x2="0" y2="28">
      <stop offset="0%" stop-color="${th.vaporCore}" stop-opacity="0"/>
      <stop offset="24%" stop-color="${th.vaporCore}" stop-opacity="0.95"/>
      <stop offset="62%" stop-color="${th.vaporCore}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="${th.vaporCore}" stop-opacity="0"/>
    </linearGradient>
    <filter id="cf-vapor-blur" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="2.1"/>
    </filter>
    <filter id="cf-vapor-soften" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="0.65"/>
    </filter>
    <filter id="cf-led-glow" x="-120%" y="-120%" width="340%" height="340%">
      <feGaussianBlur stdDeviation="1.6"/>
    </filter>
    <clipPath id="cf-chamber">
      <path d="M226.5 108 L281.5 108 L281.5 114 L278.5 151 Q277 164 263.5 164 L244.5 164 Q231 164 229.5 151 L226.5 114 Z"/>
    </clipPath>
  </defs><!--coffee-defs-end-->`;

  // Layered ethereal curling vapor ribbons (blurred outer mist + softened wispy core)
  const vaporSvg = VAPOR_STRANDS.map((strand, idx) => {
    const tr = vaporTracks[idx];
    return (
      `<g opacity="0">${animAttr('opacity', times, tr.ops)}` +
        `<path d="${tr.ds[0]}" fill="none" stroke="url(#cf-vapor-soft-grad)" stroke-width="${fmt(strand.w * 2.9)}" stroke-linecap="round" opacity="0.62" filter="url(#cf-vapor-blur)">${animAttr('d', times, tr.ds)}</path>` +
        `<path d="${tr.ds[0]}" fill="none" stroke="url(#cf-vapor-core-grad)" stroke-width="${fmt(strand.w)}" stroke-linecap="round" opacity="0.72" filter="url(#cf-vapor-soften)">${animAttr('d', times, tr.ds)}</path>` +
      `</g>`
    );
  }).join('');

  const scene = `<!--coffee-scene-start--><g class="coffee-scene" clip-path="url(#card)">
    <!-- Soft Material stage halo & minimal tabletop horizon -->
    <ellipse cx="184" cy="130" rx="148" ry="76" fill="url(#cf-stage-halo)"/>
    <rect x="38" y="175.4" width="290" height="2.2" rx="1.1" fill="url(#cf-table-grad)"/>

    <!-- Warm ambient radiance around cup when coffee is hot -->
    <ellipse cx="${CUP_X}" cy="138" rx="66" ry="46" fill="url(#cf-warm-glow)" opacity="0">${animAttr('opacity', times, warmGlowOps)}</ellipse>

    <!-- ============================================================ -->
    <!-- Stationary Minimalist Electric Kettle Base (x = 108)         -->
    <!-- ============================================================ -->
    <g id="cf-kettle-base">
      <ellipse cx="108" cy="177.2" rx="46" ry="3.4" fill="${th.shadow}" opacity="${th.shadowOp}"/>
      <rect x="68" y="166.5" width="80" height="9.8" rx="4.2" fill="url(#cf-base-grad)" stroke="${th.baseStroke}" stroke-opacity="${th.baseStrokeOp}" stroke-width="0.9"/>
      <line x1="74" y1="167.3" x2="142" y2="167.3" stroke="${th.kettleHi}" stroke-opacity="0.18" stroke-width="0.8" stroke-linecap="round"/>
      <rect x="78" y="164.8" width="60" height="2.2" rx="1.1" fill="${th.basePad}"/>
      <!-- Minimalist warmth bar + temperature dial + glowing status LED -->
      <rect x="75.5" y="170.7" width="11" height="1.5" rx="0.75" fill="${th.ledWarm}" opacity="0.42">${animAttr('opacity', times, ledOpVals)}</rect>
      <circle cx="133.5" cy="171.4" r="2.6" fill="${th.baseDial}" stroke="${th.kettleHi}" stroke-opacity="0.20" stroke-width="0.6"/>
      <circle cx="141.5" cy="171.4" r="2.4" fill="${th.ledWarm}" opacity="0.45" filter="url(#cf-led-glow)">${animAttr('opacity', times, ledOpVals)}</circle>
      <circle cx="141.5" cy="171.4" r="1.25" fill="${th.ledWarm}" opacity="0.88">${animAttr('opacity', times, ledOpVals)}</circle>
      <!-- Dynamic contact shadow of kettle resting on base -->
      <ellipse cx="108" cy="166.0" rx="31.5" ry="2.2" fill="${th.shadow}" opacity="0.42">
        ${animAttr('rx', times, baseShadowRx)}
        ${animAttr('opacity', times, baseShadowOp)}
      </ellipse>
    </g>

    <!-- ============================================================ -->
    <!-- Stationary Saucer & Double-Walled Glass Coffee Cup (x = 254) -->
    <!-- ============================================================ -->
    <g id="cf-cup-group">
      <ellipse cx="${CUP_X}" cy="177.3" rx="46" ry="3.5" fill="${th.shadow}" opacity="${th.shadowOp}"/>
      <!-- Minimalist ceramic saucer / coaster -->
      <path d="M210 170.5 Q211 176.2 227 176.2 L281 176.2 Q297 176.2 298 170.5 L293.5 169.3 Q254 173.4 214.5 169.3 Z" fill="url(#cf-saucer-grad)" stroke="${th.saucerRim}" stroke-opacity="${th.saucerRimOp}" stroke-width="0.9"/>
      <path d="M212.5 170.0 Q254 173.8 295.5 170.0" fill="none" stroke="${th.glassHi}" stroke-opacity="0.30" stroke-width="0.9" stroke-linecap="round"/>
      <!-- Cup seated shadow + subtle warm amber glass caustic glow on saucer -->
      <ellipse cx="${CUP_X}" cy="171.8" rx="25" ry="2.6" fill="${th.shadow}" opacity="0.34"/>
      <ellipse cx="${CUP_X}" cy="172.0" rx="22" ry="2.4" fill="${th.warmGlow}" opacity="0" filter="url(#cf-vapor-soften)">${animAttr('opacity', times, causticOps)}</ellipse>

      <!-- Borosilicate glass handle (right side) -->
      <path d="M285.0 124.0 C302.5 123.0 307.5 132.5 307.0 142.5 C306.5 153.0 299.5 159.5 282.5 158.0" fill="none" stroke="${th.glassHandleStroke}" stroke-opacity="${th.glassHandleOp}" stroke-width="6.4" stroke-linecap="round"/>
      <path d="M285.0 124.0 C302.5 123.0 307.5 132.5 307.0 142.5 C306.5 153.0 299.5 159.5 282.5 158.0" fill="none" stroke="${th.glassStroke}" stroke-opacity="${th.glassStrokeOp}" stroke-width="1.25" stroke-linecap="round"/>
      <path d="M291.5 125.6 C301.0 126.5 304.8 133.5 304.5 141.5" fill="none" stroke="${th.glassHi}" stroke-opacity="${fmt2(parseFloat(th.glassHiOp) * 0.85)}" stroke-width="1.35" stroke-linecap="round"/>

      <!-- Outer glass shell backdrop & inner double-wall contour -->
      <path d="M222 114 L225.5 157 Q227 171.5 243 171.5 L265 171.5 Q281 171.5 282.5 157 L286 114 Z" fill="url(#cf-glass-fill)"/>
      <path d="M226.5 114 L229.5 151 Q231 164 244.5 164 L263.5 164 Q277 164 278.5 151 L281.5 114" fill="none" stroke="${th.glassInnerStroke}" stroke-opacity="${th.glassInnerOp}" stroke-width="0.9"/>
      <path d="M222 114 A32 6.2 0 0 1 286 114" fill="none" stroke="${th.glassStroke}" stroke-opacity="${fmt2(parseFloat(th.glassStrokeOp) * 0.72)}" stroke-width="1.2"/>

      <!-- Coffee liquid clipped cleanly inside floating inner glass chamber -->
      <g clip-path="url(#cf-chamber)" opacity="0">
        ${animAttr('opacity', times, liquidOps)}
        <path d="${liquidWaveDs[0]}" fill="url(#cf-coffee-body)">
          ${animAttr('d', times, liquidWaveDs)}
        </path>
        <!-- Velvety golden-caramel crema foam band hugging beneath the meniscus -->
        <path d="${cremaBandDs[0]}" fill="url(#cf-crema-band)">
          ${animAttr('d', times, cremaBandDs)}
        </path>
        <!-- Subtle warm light refraction along left inner coffee edge -->
        <rect x="228" y="114" width="6.5" height="52" fill="${th.cremaRim}" opacity="0.11"/>
      </g>

      <!-- Golden-caramel crema meniscus ellipse (matches inner chamber curvature) -->
      <g opacity="0">
        ${animAttr('opacity', times, cremaOps)}
        <ellipse cx="${CUP_X}" cy="${cremaCyVals[0]}" rx="${cremaRxVals[0]}" ry="${cremaRyVals[0]}" fill="url(#cf-crema-grad)">
          ${animAttr('cy', times, cremaCyVals)}
          ${animAttr('rx', times, cremaRxVals)}
          ${animAttr('ry', times, cremaRyVals)}
        </ellipse>
        <ellipse cx="${CUP_X}" cy="${cremaCyVals[0]}" rx="${cremaRxVals[0]}" ry="${cremaRyVals[0]}" fill="none" stroke="${th.cremaRim}" stroke-opacity="0" stroke-width="1.15">
          ${animAttr('cy', times, cremaCyVals)}
          ${animAttr('rx', times, cremaRxVals)}
          ${animAttr('ry', times, cremaRyVals)}
          ${animAttr('stroke-opacity', times, cremaRimOps)}
        </ellipse>
        <!-- Expanding concentric pour-impact ripples -->
        <ellipse cx="${CUP_X - 1.2}" cy="${rip1Cy[0]}" rx="${rip1Rx[0]}" ry="${rip1Ry[0]}" fill="none" stroke="${th.ripple}" stroke-width="1.05" opacity="0">
          ${animAttr('cy', times, rip1Cy)}
          ${animAttr('rx', times, rip1Rx)}
          ${animAttr('ry', times, rip1Ry)}
          ${animAttr('opacity', times, rip1Op)}
        </ellipse>
        <ellipse cx="${CUP_X - 1.2}" cy="${rip2Cy[0]}" rx="${rip2Rx[0]}" ry="${rip2Ry[0]}" fill="none" stroke="${th.ripple}" stroke-width="0.9" opacity="0">
          ${animAttr('cy', times, rip2Cy)}
          ${animAttr('rx', times, rip2Rx)}
          ${animAttr('ry', times, rip2Ry)}
          ${animAttr('opacity', times, rip2Op)}
        </ellipse>
      </g>

      <!-- Parabolic coffee pouring stream (drawn behind front glass lip) -->
      <g opacity="0">
        ${animAttr('opacity', times, streamOps)}
        <path d="${streamBodyDs[0]}" fill="url(#cf-stream-grad)">
          ${animAttr('d', times, streamBodyDs)}
        </path>
        <path d="${streamHiDs[0]}" fill="none" stroke="${th.streamHi}" stroke-opacity="0.68" stroke-width="0.85" stroke-linecap="round">
          ${animAttr('d', times, streamHiDs)}
        </path>
      </g>

      <!-- Final pinch-off glossy coffee teardrop -->
      <g transform="translate(${dropTxVals[0]})" opacity="0">
        ${animTransform('translate', times, dropTxVals)}
        ${animAttr('opacity', times, dropOpVals)}
        <path d="M0 -3.2 C1.4 -0.8 2.0 0.7 1.8 1.9 A1.8 1.8 0 0 1 -1.8 1.9 C-2.0 0.7 -1.4 -0.8 0 -3.2 Z" fill="${th.streamTop}"/>
        <circle cx="0.45" cy="1.1" r="0.55" fill="${th.streamHi}" opacity="0.75"/>
      </g>

      <!-- Front borosilicate glass specular highlights & rim (ON TOP of liquid!) -->
      <path d="M229.2 122 L231.5 151.5 Q232.3 158 237.5 160.5" fill="none" stroke="${th.glassHi}" stroke-opacity="${th.glassHiOp}" stroke-width="3.0" stroke-linecap="round"/>
      <path d="M279.6 123 L277.6 150.5" fill="none" stroke="${th.glassHi}" stroke-opacity="${fmt2(parseFloat(th.glassHiOp) * 0.55)}" stroke-width="1.35" stroke-linecap="round"/>
      <path d="M236.5 167.2 Q254 170.4 271.5 167.2" fill="none" stroke="${th.glassHi}" stroke-opacity="${fmt2(parseFloat(th.glassHiOp) * 0.75)}" stroke-width="1.65" stroke-linecap="round"/>
      <path d="M222 114 L225.5 157 Q227 171.5 243 171.5 L265 171.5 Q281 171.5 282.5 157 L286 114" fill="none" stroke="${th.glassStroke}" stroke-opacity="${th.glassStrokeOp}" stroke-width="1.35" stroke-linecap="round"/>
      <path d="M222 114 A32 6.2 0 0 0 286 114" fill="none" stroke="${th.glassStroke}" stroke-opacity="${fmt2(Math.min(1, parseFloat(th.glassStrokeOp) + 0.16))}" stroke-width="1.45"/>
      <path d="M226 116.8 A28 4.4 0 0 0 252 119.6" fill="none" stroke="${th.glassHi}" stroke-opacity="${fmt2(parseFloat(th.glassHiOp) * 0.80)}" stroke-width="1.0" stroke-linecap="round"/>
    </g>

    <!-- ============================================================ -->
    <!-- Multi-Layered Silky Curling Vapor Plumes                     -->
    <!-- ============================================================ -->
    <g id="cf-vapor" opacity="${th.vaporOp}">
      ${vaporSvg}
    </g>

    <!-- ============================================================ -->
    <!-- Minimalist Gooseneck Pour-Over Kettle (Animated Rigid Body)  -->
    <!-- ============================================================ -->
    <g transform="translate(${kettlePosVals[0]})">
      ${animTransform('translate', times, kettlePosVals)}
      <g transform="rotate(${kettleRotVals[0]})">
        ${animTransform('rotate', times, kettleRotVals)}

        <!-- Sculptural counterbalanced ergonomic handle (left side) -->
        <path d="M-27 -23 C-47 -24.5 -55 -16 -54 0 L-50.5 19.5 C-49.5 24.5 -44 25.5 -41 22 C-39 19.5 -40 12 -41.2 2 C-42.4 -10 -37 -14.5 -27.5 -14 Z" fill="${th.handleMain}" stroke="${th.handleEdge}" stroke-width="0.9"/>
        <!-- Warm walnut grip insert on outer spine of handle -->
        <path d="M-50.6 -6.5 C-51.8 1 -50.6 10 -48.6 17.5" fill="none" stroke="url(#cf-wood-grad)" stroke-width="2.4" stroke-linecap="round" opacity="0.90"/>

        <!-- Graceful swan-neck gooseneck spout (right side) -->
        <path d="M27.5 11.5 C36.5 12 42.5 5 45.2 -7.5 C47.5 -18.5 49.5 -32.5 57.5 -37.2 L65.5 -38.5 L66.2 -35.8 L60.2 -32.2 C54.5 -28.5 52.8 -16.5 50.5 -5.5 C47.5 10.5 40.5 23 29.5 24.5 Z" fill="url(#cf-spout-grad)" stroke="${th.kettleRim}" stroke-opacity="${th.kettleRimOp}" stroke-width="0.85" stroke-linejoin="round"/>
        <path d="M34 11 C42 8 46.5 -4 48.5 -16 C50.5 -26 54 -33.5 62.5 -36.8" fill="none" stroke="${th.spoutHi}" stroke-opacity="${th.spoutHiOp}" stroke-width="1.25" stroke-linecap="round"/>

        <!-- Recessed matte lid & warm walnut knob -->
        <path d="M-23.5 -32.5 Q-23.5 -36.5 -17.5 -36.5 L17.5 -36.5 Q23.5 -36.5 23.5 -32.5 Z" fill="${th.kettleMid}" stroke="${th.kettleRim}" stroke-opacity="${th.kettleRimOp}" stroke-width="0.8"/>
        <circle cx="-11" cy="-34.4" r="0.9" fill="${th.basePad}" opacity="0.8"/>
        <circle cx="-14.2" cy="-34.4" r="0.9" fill="${th.basePad}" opacity="0.8"/>
        <circle cx="12.5" cy="-34.4" r="0.9" fill="${th.basePad}" opacity="0.8"/>
        <!-- Brushed copper collar & sculpted walnut lid knob -->
        <rect x="-8.5" y="-38.0" width="17" height="2.0" rx="1.0" fill="${th.kettleTrim}" opacity="${th.kettleTrimOp}"/>
        <path d="M-6.2 -38.0 L-7.4 -43.5 Q-7.5 -46.2 -4.2 -46.2 L4.2 -46.2 Q7.5 -46.2 7.4 -43.5 L6.2 -38.0 Z" fill="url(#cf-wood-grad)"/>
        <line x1="-4.5" y1="-44.8" x2="3.5" y2="-44.8" stroke="${th.glassHi}" stroke-opacity="0.32" stroke-width="0.9" stroke-linecap="round"/>

        <!-- Iconic tapered minimalist kettle body (local y: -33 .. +33) -->
        <path d="M-26.2 -32.2 L26.2 -32.2 Q27.8 -32.2 28.2 -29.5 L32.2 26.5 Q32.6 33.0 25.8 33.0 L-25.8 33.0 Q-32.6 33.0 -32.2 26.5 L-28.2 -29.5 Q-27.8 -32.2 -26.2 -32.2 Z" fill="url(#cf-kettle-body)" stroke="${th.kettleRim}" stroke-opacity="${th.kettleRimOp}" stroke-width="0.95"/>
        <!-- Cylindrical vertical matte sheen on left-center flank + delicate right rim bounce -->
        <path d="M-16.5 -26.5 L-19.2 25.5" fill="none" stroke="${th.kettleHi}" stroke-opacity="${th.kettleHiOp}" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M-11.2 -26.5 L-13.2 25.5" fill="none" stroke="${th.kettleHi}" stroke-opacity="${fmt2(parseFloat(th.kettleHiOp) * 0.45)}" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M25.6 -25.5 L28.4 23.5" fill="none" stroke="${th.kettleRightRim}" stroke-opacity="${th.kettleRightRimOp}" stroke-width="1.15" stroke-linecap="round"/>
        <!-- Shoulder bevel & warm copper-bronze base trim -->
        <line x1="-26.2" y1="-31.4" x2="26.2" y2="-31.4" stroke="${th.kettleHi}" stroke-opacity="0.24" stroke-width="0.85" stroke-linecap="round"/>
        <line x1="-29.5" y1="28.6" x2="29.5" y2="28.6" stroke="${th.kettleTrim}" stroke-opacity="${th.kettleTrimOp}" stroke-width="1.4" stroke-linecap="round"/>
      </g>
    </g>
  </g><!--coffee-scene-end-->`;

  return { defs, scene };
}

// ============================================================================
// 9. Idempotent Strip & Inject Across Assets
// ============================================================================
function stripAllInjections(svg) {
  let out = svg;
  out = out.replace(/<!--serp-defs-start-->[\s\S]*?<!--serp-defs-end-->/g, '');
  out = out.replace(/<!--serp-snake-start-->[\s\S]*?<!--serp-snake-end-->/g, '');
  out = out.replace(/<!--serp-snake-over-start-->[\s\S]*?<!--serp-snake-over-end-->/g, '');
  out = out.replace(/<!--serp-snake-under-start-->[\s\S]*?<!--serp-snake-under-end-->/g, '');
  out = out.replace(/<!--serp-css-start-->[\s\S]*?<!--serp-css-end-->/g, '');
  const fgMatch = out.match(/<!--serp-fg-start-->([\s\S]*?)<!--serp-fg-end-->/);
  if (fgMatch) {
    out = out.replace(/<!--serp-fg-start-->[\s\S]*?<!--serp-fg-end-->/, '');
    out = out.replace('<!--serp-fg-anchor-->', fgMatch[1]);
  }
  out = out.replace(/<!--coffee-defs-start-->[\s\S]*?<!--coffee-defs-end-->/g, '');
  out = out.replace(/<!--coffee-scene-start-->[\s\S]*?<!--coffee-scene-end-->/g, '');
  out = out.replace(/<!--coffee-css-start-->[\s\S]*?<!--coffee-css-end-->/g, '');
  return out;
}

function injectHeroSVG(svg, themeName) {
  let out = stripAllInjections(svg);
  const { defs, scene } = buildCoffeeScene(themeName);

  out = out.replace('</style>', `</style>${defs}`);

  const avaAnchor = '<clipPath id="ava">';
  if (out.includes(avaAnchor)) {
    out = out.replace(avaAnchor, `${scene}${avaAnchor}`);
  } else {
    out = out.replace('</svg>', `${scene}</svg>`);
  }
  return out;
}

function main() {
  const socialFiles = [
    'social-l', 'social-1', 'social-2', 'social-3', 'social-4', 'social-5', 'social-r',
  ];
  for (const base of socialFiles) {
    for (const theme of ['dark', 'light']) {
      const p = path.join(ASSETS_DIR, `${base}-${theme}.svg`);
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, 'utf8');
      const cleaned = stripAllInjections(raw);
      if (cleaned !== raw) {
        fs.writeFileSync(p, cleaned, 'utf8');
        console.log(`Cleaned legacy injection from ${base}-${theme}.svg`);
      }
    }
  }

  for (const theme of ['dark', 'light']) {
    const fileName = `hero-${theme}.svg`;
    const filePath = path.join(ASSETS_DIR, fileName);
    if (!fs.existsSync(filePath)) {
      console.warn(`Missing ${fileName}, skipping.`);
      continue;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const updated = injectHeroSVG(raw, theme);
    fs.writeFileSync(filePath, updated, 'utf8');
    console.log(`Injected coffee scene into ${fileName} (${(updated.length / 1024).toFixed(1)} KB)`);
  }
}

main();
