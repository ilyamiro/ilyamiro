#!/usr/bin/env node
/**
 * Injects a clean, flat Material 3 minimalist animated pour-over coffee kettle
 * and cup scene into the left half of Expressive Profile hero SVGs (dark & light),
 * and strips any legacy or previous injections cleanly (idempotent).
 *
 * Design language:
 *   - Pure flat Material 3 Expressive geometry (no photorealistic gradients,
 *     specular streaks, blur halos, or fussy micro-details).
 *   - Harmonized directly with the profile card's Vibrant Material You tokens
 *     plus two clean flat warm coffee/crema tones.
 *
 * Choreography (14.0s seamless loop):
 *   0.00 - 0.60s : Calm rest (kettle seated, empty cup)
 *   0.60 - 2.05s : Kettle smoothly lifts, glides right, and tilts to pour
 *   2.05 - 2.30s : Clean parabolic coffee stream arcs from spout into cup
 *   2.30 - 5.55s : Coffee fills smoothly (0% -> 82%) with gentle surface wave
 *   5.55 - 6.00s : Stream pinches off cleanly into a single minimal drop
 *   6.00 - 7.35s : Kettle tilts back and settles softly onto its rest spot
 *   7.35 - 10.10s: Full warm cup sits serenely with 3 crisp rising vapor waves
 *  10.10 - 13.10s: Coffee gradually and smoothly empties (82% -> 0%) as vapor fades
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
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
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
// 2. Clean Geometric Scene Layout (Left Half: x in [0, 338], ground y = 172)
// ============================================================================
const KETTLE_REST_X = 113;
const KETTLE_REST_Y = 132; // kettle bottom at local y = +40 -> rests cleanly at y = 172
const KETTLE_POUR_X = 136;
const KETTLE_POUR_Y = 81;

// Spout tip in local kettle coordinates (pivot = 0,0)
const SPOUT_LOCAL_X = 68.0;
const SPOUT_LOCAL_Y = -40.5;

// Official 24x24 GitHub Octocat mark for kettle engraving
const GITHUB_MARK_D =
  'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12';

// Minimalist rounded cup centered at x = 239 (tighter kettle-cup gap, symmetrically centered in [0, 338])
const CUP_X = 239;
const CUP_FILL_EMPTY_Y = 167.5; // flush with inner #cf-cup-clip floor (y = 167.5)
const CUP_FILL_FULL_Y = 129.0;

// Exact synchronized stream launch & cup-floor impact timestamps
const T_STREAM_START = 2.05;
const T_IMPACT = 2.28;

// ============================================================================
// 3. Analytical Kinematics
// ============================================================================
function evalKettle(t) {
  let kx = KETTLE_REST_X;
  let ky = KETTLE_REST_Y;
  let deg = 0;

  if (t >= 0.60 && t < 2.05) {
    const u = seg(t, 0.60, 2.05);
    const ePos = easeEmphasized(u);
    const eLift = smoothstep(clamp(u * 1.15, 0, 1));
    const eTilt = smootherstep(seg(u, 0.22, 1.0));
    kx = lerp(KETTLE_REST_X, KETTLE_POUR_X, ePos);
    ky = lerp(KETTLE_REST_Y, KETTLE_POUR_Y, eLift) - Math.sin(u * Math.PI) * 4.5;
    deg = lerp(0, 40.5, eTilt);
  } else if (t >= 2.05 && t < 5.55) {
    const u = seg(t, 2.05, 5.55);
    kx = KETTLE_POUR_X + Math.sin(u * Math.PI) * 1.4;
    ky = KETTLE_POUR_Y - Math.sin(u * Math.PI) * 1.6;
    deg = 40.5 + smoothstep(u) * 4.0;
  } else if (t >= 5.55 && t < 6.00) {
    const u = seg(t, 5.55, 6.00);
    const e = smoothstep(u);
    kx = lerp(KETTLE_POUR_X, KETTLE_POUR_X - 4.0, e);
    ky = lerp(KETTLE_POUR_Y, KETTLE_POUR_Y + 2.0, e);
    deg = lerp(44.5, 31.5, e);
  } else if (t >= 6.00 && t < 7.35) {
    const u = seg(t, 6.00, 7.35);
    const ePos = easeEmphasized(u);
    const eTilt = smootherstep(seg(u, 0.0, 0.78));
    kx = lerp(KETTLE_POUR_X - 4.0, KETTLE_REST_X, ePos);
    ky = lerp(KETTLE_POUR_Y + 2.0, KETTLE_REST_Y, ePos) - Math.sin(u * Math.PI) * 4.0;
    deg = lerp(31.5, 0, eTilt);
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
  if (t <= T_IMPACT) return 0;
  if (t < 5.70) {
    // Physical constant-flow-rate fill: non-zero initial slope right at T_IMPACT (0ms lag!),
    // easing out smoothly as the stream tapers and pinches off toward 5.70s.
    const u = seg(t, T_IMPACT, 5.70);
    return 1 - Math.pow(1 - u, 1.55);
  }
  if (t < 10.10) return 1;
  if (t < 13.10) return 1 - smootherstep(seg(t, 10.10, 13.10));
  return 0;
}

function evalHeat(t) {
  if (t < 3.10) return 0;
  if (t < 5.30) return smoothstep(seg(t, 3.10, 5.30)) * 0.90;
  if (t < 6.20) return lerp(0.90, 1.0, smoothstep(seg(t, 5.30, 6.20)));
  if (t < 10.25) return 1.0;
  if (t < 12.60) return 1 - smoothstep(seg(t, 10.25, 12.60));
  return 0;
}

// ============================================================================
// 4. Minimal Parabolic Stream Path (Clean Rounded Stroke Arc)
// ============================================================================
function buildStreamPath(t, kettle, fill) {
  const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);
  const targetX = CUP_X - 1.0;

  let topFrac = 0;
  let botFrac = 0;
  let width = 0;
  let opacity = 0;

  if (t >= T_STREAM_START && t < T_IMPACT) {
    const u = seg(t, T_STREAM_START, T_IMPACT);
    topFrac = 0;
    botFrac = easeOutCubic(u);
    width = lerp(2.8, 3.8, smoothstep(u));
    opacity = smoothstep(clamp(u * 3.5, 0, 1));
  } else if (t >= T_IMPACT && t < 5.55) {
    topFrac = 0;
    botFrac = 1;
    const tail = seg(t, 5.05, 5.55);
    width = lerp(3.8, 2.6, smoothstep(tail));
    opacity = 1;
  } else if (t >= 5.55 && t < 5.83) {
    const u = seg(t, 5.55, 5.83);
    topFrac = easeInQuad(u);
    botFrac = 1;
    width = lerp(2.6, 1.4, smoothstep(u));
    opacity = 1 - smoothstep(seg(u, 0.72, 1.0));
  }

  const p0x = kettle.spoutX;
  const p0y = kettle.spoutY;
  const p2x = targetX;
  // At impact (fill = 0), stream tip lands cleanly at inner cup floor (167.5);
  // as coffee rises, stream penetrates 1.8px into the surface for a seamless join.
  const p2y = surfaceY + lerp(0, 1.8, smoothstep(seg(fill, 0, 0.08)));
  const dx = Math.max(8, p2x - p0x);
  const p1x = p0x + dx * 0.74;
  const p1y = p0y + Math.max(3, (p2y - p0y) * 0.14);

  const evalQ = (s) => {
    const im = 1 - s;
    return [
      im * im * p0x + 2 * im * s * p1x + s * s * p2x,
      im * im * p0y + 2 * im * s * p1y + s * s * p2y,
    ];
  };

  if (opacity <= 0.001 || botFrac - topFrac <= 0.02) {
    const x = fmt(p0x);
    const y = fmt(p0y);
    return { d: `M${x} ${y}Q${x} ${y} ${x} ${y}`, width: '2.0', opacity: 0 };
  }

  const sm = (topFrac + botFrac) * 0.5;
  const [aX, aY] = evalQ(topFrac);
  const [mX, mY] = evalQ(sm);
  const [bX, bY] = evalQ(botFrac);
  const cX = 2 * mX - 0.5 * (aX + bX);
  const cY = 2 * mY - 0.5 * (aY + bY);

  return {
    d: `M${fmt(aX)} ${fmt(aY)}Q${fmt(cX)} ${fmt(cY)} ${fmt(bX)} ${fmt(bY)}`,
    width: fmt2(width),
    opacity,
  };
}

// ============================================================================
// 5. Flat Minimalist Coffee Liquid + Crisp Crema Layer
// ============================================================================
function buildLiquidPaths(t, fill) {
  const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);

  let amp = 0;
  if (t > T_IMPACT && t < 6.50) {
    const inEnv = smoothstep(seg(t, T_IMPACT, T_IMPACT + 0.38));
    const outEnv = 1 - smoothstep(seg(t, 5.70, 6.50));
    amp = 2.4 * inEnv * outEnv;
  } else if (t >= 10.10 && t < 13.10) {
    amp = 0.8 * Math.sin(seg(t, 10.10, 13.10) * Math.PI);
  }

  const phase = t * 5.0;
  const xL = CUP_X - 30;
  const xM = CUP_X;
  const xR = CUP_X + 30;
  const yL = surfaceY + Math.sin(phase) * amp;
  const yC1 = surfaceY - Math.cos(phase * 1.1) * amp * 1.2;
  const yM = surfaceY + Math.sin(phase + 1.8) * amp * 0.6;
  const yC2 = surfaceY + Math.cos(phase * 1.1) * amp * 1.2;
  const yR = surfaceY - Math.sin(phase) * amp;

  const bodyD =
    `M${fmt(xL)} ${fmt(yL)}` +
    `Q${fmt(CUP_X - 15)} ${fmt(yC1)} ${fmt(xM)} ${fmt(yM)}` +
    `Q${fmt(CUP_X + 15)} ${fmt(yC2)} ${fmt(xR)} ${fmt(yR)}` +
    `L${fmt(xR)} 175L${fmt(xL)} 175Z`;

  // Clean flat 4.5px crema top strip (pure geometric Material layering!)
  const capH = lerp(1.5, 4.8, smoothstep(seg(fill, 0.08, 0.45)));
  const capD =
    `M${fmt(xL)} ${fmt(yL)}` +
    `Q${fmt(CUP_X - 15)} ${fmt(yC1)} ${fmt(xM)} ${fmt(yM)}` +
    `Q${fmt(CUP_X + 15)} ${fmt(yC2)} ${fmt(xR)} ${fmt(yR)}` +
    `L${fmt(xR)} ${fmt(yR + capH)}` +
    `Q${fmt(CUP_X + 15)} ${fmt(yC2 + capH)} ${fmt(xM)} ${fmt(yM + capH)}` +
    `Q${fmt(CUP_X - 15)} ${fmt(yC1 + capH)} ${fmt(xL)} ${fmt(yL + capH)}Z`;

  return { bodyD, capD };
}

// ============================================================================
// 6. Fluid Tapered Vapor Ribbons (0px-Tipped Filled Splines + Upward Wave)
// ============================================================================
// Waves travel smoothly UPWARD (y * k + omega * t); ribbon width tapers to 0px
// at both the start and end (r(h) = rMax * sin(pi * h)^1.35) for airy tips.
const STEAM_LINES = [
  { xBase: CUP_X - 11, driftX: -5.5, baseH: 52, breathH: 5, sway: 4.8, wCycles: 5, sCycles: 3, bCycles: 2, phase: 0.00, rMax: 0.72, opScale: 0.82 },
  { xBase: CUP_X,      driftX:  1.0, baseH: 64, breathH: 6, sway: 5.8, wCycles: 4, sCycles: 7, bCycles: 3, phase: 2.10, rMax: 0.88, opScale: 1.00 },
  { xBase: CUP_X + 11, driftX:  5.5, baseH: 54, breathH: 5, sway: 5.0, wCycles: 6, sCycles: 4, bCycles: 2, phase: 4.20, rMax: 0.70, opScale: 0.80 },
];

function buildSteamFrame(line, t, heat) {
  const uLoop = t / LOOP_DUR;
  const omega1 = uLoop * Math.PI * 2 * line.wCycles + line.phase;
  const omega2 = uLoop * Math.PI * 2 * line.sCycles + line.phase * 1.7;
  const breath = Math.sin(uLoop * Math.PI * 2 * line.bCycles + line.phase);

  const yBot = 116;
  const height = line.baseH + breath * line.breathH;
  const yTop = yBot - height;

  // Sample 6 centerline points (k = 0..5) for silky fluid S-curves
  const N = 5;
  const center = [];
  for (let k = 0; k <= N; k++) {
    const h = k / N;
    const y = lerp(yBot, yTop, h);
    const amp = line.sway * (0.14 + 0.96 * Math.pow(h, 0.85));
    const wave =
      Math.sin(y * 0.135 + omega1) * amp +
      Math.sin(y * 0.078 + omega2) * (amp * 0.34);
    const drift = line.driftX * Math.pow(h, 1.4);
    center.push([line.xBase + drift + wave, y]);
  }

  // Offset left and right boundaries by tapered half-width r(h) -> 0 at h=0 and h=1
  const left = [];
  const right = [];
  for (let k = 0; k <= N; k++) {
    const h = k / N;
    const prev = center[Math.max(0, k - 1)];
    const next = center[Math.min(N, k + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const r = k === 0 || k === N ? 0 : line.rMax * Math.pow(Math.sin(Math.PI * h), 1.35);
    left.push([center[k][0] + nx * r, center[k][1] + ny * r]);
    right.push([center[k][0] - nx * r, center[k][1] - ny * r]);
  }

  // Smooth C1 cubic Bezier chain helper
  const chainC = (pts) => {
    const m = pts.length - 1;
    const tan = (idx) => {
      const a = pts[Math.max(0, idx - 1)];
      const b = pts[Math.min(m, idx + 1)];
      const sc = idx === 0 || idx === m ? 0.34 : 0.20;
      return [(b[0] - a[0]) * sc, (b[1] - a[1]) * sc];
    };
    let out = '';
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[i + 1];
      const ta = tan(i), tb = tan(i + 1);
      out += `C${fmt(a[0] + ta[0])} ${fmt(a[1] + ta[1])} ${fmt(b[0] - tb[0])} ${fmt(b[1] - tb[1])} ${fmt(b[0])} ${fmt(b[1])}`;
    }
    return out;
  };

  // Closed tapered ribbon: bottom tip -> left edge up -> top tip -> right edge down -> Z
  const rightRev = [...right].reverse();
  const d =
    `M${fmt(left[0][0])} ${fmt(left[0][1])}` +
    chainC(left) +
    chainC(rightRev) +
    'Z';

  const opBreath = 0.74 + 0.26 * Math.sin(uLoop * Math.PI * 2 * (line.bCycles + 1) + line.phase * 0.9);
  const opacity = heat * line.opScale * opBreath;

  return { d, opacity };
}

// ============================================================================
// 7. Flat Material 3 Expressive Palettes (Only 6-7 Clean Flat Colors!)
// ============================================================================
const THEMES = {
  dark: {
    // Pure Material 3 tonal tokens matching #221e28 card + #523f5f chips + #d2bbff primary
    shadow: '#15121a',
    kettleBody: '#523f5f',     // exact M3 secondaryContainer chip tone
    kettleHandle: '#665078',   // clean lighter tonal handle so silhouette pops on #221e28
    kettleLid: '#3d2e4a',      // clean deeper tonal lid collar
    kettleKnob: '#d2bbff',     // exact M3 primary lavender knob
    engraveDeep: '#2b1f36',    // carved top inner shadow of GitHub engraving
    engraveFloor: '#3d2d4a',   // recessed floor of GitHub engraving
    engraveHi: '#d2bbff',      // subtle lower lip catchlight
    engraveHiOp: '0.24',
    cupFill: '#2c2636',        // subtle elevated cup chamber
    cupStroke: '#d2bbff',      // exact M3 primary outline
    coffee: '#7a4932',         // clean flat warm espresso
    crema: '#d9a06c',          // clean flat warm caramel crema
    steam: '#e8dfee',          // exact M3 onSurface vapor
    steamOp: '0.78',
  },
  light: {
    // Pure Material 3 tonal tokens matching #f3ebfa card + #eaddff/#f2daff containers + #7706ff primary
    shadow: '#ddd0ee',
    kettleBody: '#523f5f',     // exact M3 onSecondaryContainer plum (cohesive, not harsh black)
    kettleHandle: '#3d2e4a',   // clean darker plum handle
    kettleLid: '#3d2e4a',      // clean deeper lid collar
    kettleKnob: '#7706ff',     // exact M3 primary violet knob (matches avatar ring)
    engraveDeep: '#2b1f36',    // carved top inner shadow of GitHub engraving
    engraveFloor: '#3d2d4a',   // recessed floor of GitHub engraving
    engraveHi: '#eaddff',      // subtle lower lip catchlight
    engraveHiOp: '0.26',
    cupFill: '#ffffff',        // crisp bright clean ceramic interior
    cupStroke: '#523f5f',      // exact M3 onSecondaryContainer outline
    coffee: '#75422a',         // clean flat warm espresso
    crema: '#d4965f',          // clean flat warm caramel crema
    steam: '#6f5587',          // crisp soft plum vapor
    steamOp: '0.68',
  },
};

// ============================================================================
// 8. Build Minimalist SVG Scene
// ============================================================================
function buildCoffeeScene(themeName) {
  const th = THEMES[themeName];

  const times = [];
  const kettlePosVals = [];
  const kettleRotVals = [];
  const kettleShadowRx = [];
  const kettleShadowOp = [];

  const streamDs = [];
  const streamWs = [];
  const streamOps = [];

  const dropTxVals = [];
  const dropOpVals = [];

  const liquidBodyDs = [];
  const liquidCapDs = [];
  const liquidOps = [];

  const steamTracks = STEAM_LINES.map(() => ({ ds: [], ops: [] }));

  // Build unified sample grid: uniform 10 Hz + exact sub-20ms keyframes around impact & pinch-off
  const rawTimes = [];
  for (let i = 0; i <= NUM_SAMPLES; i++) rawTimes.push((i / NUM_SAMPLES) * LOOP_DUR);
  const extraT = [2.05, 2.15, 2.24, 2.26, 2.28, 2.29, 2.31, 2.34, 2.38, 5.55, 5.70, 5.83, 6.00];
  for (const et of extraT) rawTimes.push(et);
  rawTimes.sort((a, b) => a - b);
  const sampleT = [];
  for (const tv of rawTimes) {
    if (sampleT.length === 0 || tv - sampleT[sampleT.length - 1] > 0.002) {
      sampleT.push(tv);
    }
  }

  for (const t of sampleT) {
    const u = t / LOOP_DUR;
    times.push(u);

    const k = evalKettle(t);
    const fill = evalFill(t);
    const heat = evalHeat(t);
    const surfaceY = lerp(CUP_FILL_EMPTY_Y, CUP_FILL_FULL_Y, fill);

    kettlePosVals.push(`${fmt(k.kx)} ${fmt(k.ky)}`);
    kettleRotVals.push(fmt(k.deg));
    kettleShadowRx.push(fmt(lerp(38, 20, k.lift)));
    kettleShadowOp.push(fmt2(lerp(0.65, 0.16, k.lift)));

    // Minimal parabolic pour stream
    const st = buildStreamPath(t, k, fill);
    streamDs.push(st.d);
    streamWs.push(st.width);
    streamOps.push(fmt2(st.opacity));

    // Clean single pinch-off drop (5.72s -> 6.00s)
    if (t >= 5.72 && t <= 6.02) {
      const du = seg(t, 5.72, 6.00);
      const dropX = lerp(k.spoutX + 4, CUP_X - 1.0, du);
      const dropY = lerp(k.spoutY + 3, surfaceY, du * du);
      const dropOp = smoothstep(seg(du, 0, 0.18)) * (1 - smoothstep(seg(du, 0.85, 1.0)));
      dropTxVals.push(`${fmt(dropX)} ${fmt(dropY)}`);
      dropOpVals.push(fmt2(dropOp));
    } else {
      dropTxVals.push(`${fmt(CUP_X - 1.0)} ${fmt(CUP_FILL_FULL_Y)}`);
      dropOpVals.push('0');
    }

    // Flat coffee + crema top band: visible immediately upon impact (0ms lag!)
    const liq = buildLiquidPaths(t, fill);
    liquidBodyDs.push(liq.bodyD);
    liquidCapDs.push(liq.capD);
    const liqOp = t < T_IMPACT ? 0 : (t <= 6.0 ? 1 : smoothstep(seg(fill, 0.0, 0.015)));
    liquidOps.push(fmt2(liqOp));

    // 3 fluid tapered traveling-wave steam ribbons
    for (let sIdx = 0; sIdx < STEAM_LINES.length; sIdx++) {
      const sf = buildSteamFrame(STEAM_LINES[sIdx], t, heat);
      steamTracks[sIdx].ds.push(sf.d);
      steamTracks[sIdx].ops.push(fmt2(sf.opacity));
    }
  }

  // Parameterized cup silhouette paths centered cleanly around CUP_X
  const cupClipD =
    `M${CUP_X - 23} 122 L${CUP_X + 23} 122 L${CUP_X + 23} 152 ` +
    `Q${CUP_X + 23} 167.5 ${CUP_X + 7.5} 167.5 L${CUP_X - 7.5} 167.5 ` +
    `Q${CUP_X - 23} 167.5 ${CUP_X - 23} 152 Z`;
  const cupBodyD =
    `M${CUP_X - 25} 120 L${CUP_X + 25} 120 Q${CUP_X + 28} 120 ${CUP_X + 28} 123 ` +
    `L${CUP_X + 28} 152 Q${CUP_X + 28} 172 ${CUP_X + 8} 172 L${CUP_X - 8} 172 ` +
    `Q${CUP_X - 28} 172 ${CUP_X - 28} 152 L${CUP_X - 28} 123 Q${CUP_X - 28} 120 ${CUP_X - 25} 120 Z`;
  const cupHandleD =
    `M${CUP_X + 27} 130 L${CUP_X + 33} 130 A11.5 11.5 0 0 1 ${CUP_X + 33} 153 L${CUP_X + 27} 153`;

  // Minimal <defs>: cup liquid clipPath, GitHub engraving clipPath, and vertical vapor alpha fade
  const defs = `<!--coffee-defs-start--><defs>
    <clipPath id="cf-cup-clip">
      <path d="${cupClipD}"/>
    </clipPath>
    <clipPath id="cf-gh-clip">
      <path d="${GITHUB_MARK_D}" transform="translate(-17.04 -16.04) scale(1.42)"/>
    </clipPath>
    <linearGradient id="cf-steam-fade" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="${th.steam}" stop-opacity="0"/>
      <stop offset="22%" stop-color="${th.steam}" stop-opacity="0.95"/>
      <stop offset="68%" stop-color="${th.steam}" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="${th.steam}" stop-opacity="0"/>
    </linearGradient>
  </defs><!--coffee-defs-end-->`;

  const steamSvg = STEAM_LINES.map((_, idx) => {
    const tr = steamTracks[idx];
    return (
      `<path d="${tr.ds[0]}" fill="url(#cf-steam-fade)" opacity="0">` +
        animAttr('d', times, tr.ds) +
        animAttr('opacity', times, tr.ops) +
      `</path>`
    );
  }).join('');

  const scene = `<!--coffee-scene-start--><g class="coffee-scene" clip-path="url(#card)">
    <!-- Matching flat ground shadows on unified y = 173.5 plane -->
    <ellipse cx="${KETTLE_REST_X}" cy="173.5" rx="38" ry="3.0" fill="${th.shadow}" opacity="0.65">
      ${animAttr('rx', times, kettleShadowRx)}
      ${animAttr('opacity', times, kettleShadowOp)}
    </ellipse>
    <ellipse cx="${CUP_X}" cy="173.5" rx="25" ry="3.0" fill="${th.shadow}" opacity="0.65"/>

    <!-- Minimalist flat cup (x = ${CUP_X}, seated directly on ground y = 172) -->
    <g id="cf-cup">
      <!-- Clean geometric rounded C-handle -->
      <path d="${cupHandleD}" fill="none" stroke="${th.cupStroke}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>

      <!-- Flat cup body interior (soft rounded top corners) -->
      <path d="${cupBodyD}" fill="${th.cupFill}"/>

      <!-- Coffee liquid clipped cleanly inside cup with uniform Material inset -->
      <g clip-path="url(#cf-cup-clip)" opacity="0">
        ${animAttr('opacity', times, liquidOps)}
        <path d="${liquidBodyDs[0]}" fill="${th.coffee}">
          ${animAttr('d', times, liquidBodyDs)}
        </path>
        <path d="${liquidCapDs[0]}" fill="${th.crema}">
          ${animAttr('d', times, liquidCapDs)}
        </path>
      </g>

      <!-- Clean parabolic coffee pouring stream -->
      <path d="${streamDs[0]}" fill="none" stroke="${th.coffee}" stroke-width="3.6" stroke-linecap="round" opacity="0">
        ${animAttr('d', times, streamDs)}
        ${animAttr('stroke-width', times, streamWs)}
        ${animAttr('opacity', times, streamOps)}
      </path>

      <!-- Single clean minimal pinch-off drop -->
      <g transform="translate(${dropTxVals[0]})" opacity="0">
        ${animTransform('translate', times, dropTxVals)}
        ${animAttr('opacity', times, dropOpVals)}
        <circle cx="0" cy="0" r="2.2" fill="${th.coffee}"/>
      </g>

      <!-- Crisp uniform Material cup outline (drawn on top of liquid & stream) -->
      <path d="${cupBodyD}" fill="none" stroke="${th.cupStroke}" stroke-width="3.2" stroke-linejoin="round"/>
    </g>

    <!-- 3 crisp minimal Material vapor waves -->
    <g id="cf-steam" opacity="${th.steamOp}">
      ${steamSvg}
    </g>

    <!-- Clean flat Material gooseneck kettle (animated rigid body) -->
    <g transform="translate(${kettlePosVals[0]})">
      ${animTransform('translate', times, kettlePosVals)}
      <g transform="rotate(${kettleRotVals[0]})">
        ${animTransform('rotate', times, kettleRotVals)}

        <!-- Clean geometric rounded handle -->
        <path d="M-28 -25 L-42.5 -25 A13 13 0 0 0 -55.5 -12 L-55.5 15 A11 11 0 0 0 -44.5 26 L-31 26" fill="none" stroke="${th.kettleHandle}" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>

        <!-- Iconic sleek single-stroke gooseneck spout -->
        <path d="M29.5 20 C44.5 20 49 4 52.5 -16 C55.5 -31 60 -41 69 -40.5" fill="none" stroke="${th.kettleBody}" stroke-width="6.8" stroke-linecap="round"/>

        <!-- Flat minimalist lid & Material primary pill knob -->
        <rect x="-23.5" y="-44.5" width="47" height="6.5" rx="3.25" fill="${th.kettleLid}"/>
        <rect x="-8.5" y="-52.5" width="17" height="8.5" rx="4.25" fill="${th.kettleKnob}"/>

        <!-- Clean tapered flat Material kettle body (+35% height, +15% width) -->
        <path d="M-25.5 -38 L25.5 -38 Q28.8 -38 29.4 -33.8 L34.2 31 Q34.8 40 26 40 L-26 40 Q-34.8 40 -34.2 31 L-29.4 -33.8 Q-28.8 -38 -25.5 -38 Z" fill="${th.kettleBody}"/>

        <!-- Prominent debossed / engraved GitHub Octocat imprint on kettle body -->
        <g id="cf-gh-engrave">
          <!-- Lower lip bevel catchlight -->
          <path d="${GITHUB_MARK_D}" transform="translate(-17.04 -14.94) scale(1.42)" fill="${th.engraveHi}" opacity="${th.engraveHiOp}"/>
          <!-- Recessed carved base (forms crisp top inner shadow) -->
          <path d="${GITHUB_MARK_D}" transform="translate(-17.04 -16.04) scale(1.42)" fill="${th.engraveDeep}"/>
          <!-- Recessed flat floor shifted slightly down inside clip for razor-sharp deboss depth -->
          <g clip-path="url(#cf-gh-clip)">
            <path d="${GITHUB_MARK_D}" transform="translate(-17.04 -14.94) scale(1.42)" fill="${th.engraveFloor}"/>
          </g>
        </g>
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
