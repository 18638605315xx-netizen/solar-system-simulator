import { ALPHA_CEN_ORIGIN, auToScene, BODY_BY_ID, BODIES, type BodyDef } from "@/lib/solar/bodies";
import {
  isSiriusBody,
  SIRIUS_BARYCENTER,
  SIRIUS_EPOCH_MEAN_ANOMALY,
  writeSiriusOffset,
} from "@/lib/solar/sirius";
import * as THREE from "three";

export const TRAIL_MAX = 220;

const EPOCH = Date.UTC(2026, 11, 22);
const EARTH_SPIN = Math.abs(BODIES.find((body) => body.id === "earth")?.spin ?? Math.PI * 2 / 7.5);
const DAYS_PER_SECOND = EARTH_SPIN / (Math.PI * 2);

export type RuntimeBody = {
  angle: number;
  spin: number;
  position: THREE.Vector3;
  trail: Float32Array;
  trailCount: number;
};

const runtime = new Map<string, RuntimeBody>();
let simDays = 0;
const baryTmp = new THREE.Vector3();
const offsetTmp = new THREE.Vector3();
const PLUTO_FROM_BARY = 0.1002;
const CHARON_FROM_BARY = 0.8226;
const alphaOrigin = new THREE.Vector3(...ALPHA_CEN_ORIGIN);
const siriusOffset = new THREE.Vector3();

function placeCharon(bary: THREE.Vector3) {
  const pluto = runtime.get("pluto");
  const charon = runtime.get("charon");
  const def = BODY_BY_ID.charon;
  if (!pluto || !charon || !def) return;
  const z0 = Math.sin(charon.angle);
  offsetTmp.set(Math.cos(charon.angle), z0 * Math.sin(def.inclination), z0 * Math.cos(def.inclination));
  pluto.position.copy(bary).addScaledVector(offsetTmp, -PLUTO_FROM_BARY);
  charon.position.copy(bary).addScaledVector(offsetTmp, CHARON_FROM_BARY);
}

export function writeOrbitPosition(
  def: BodyDef,
  angle: number,
  target: THREE.Vector3,
  anomaly: "mean" | "true" = "mean",
  wrap = true,
) {
  if (!def.eccentricity || !def.semiMajorAu) {
    if (def.orbit === 0) {
      target.set(0, 0, 0);
      return;
    }
    const x = Math.cos(angle) * def.orbit;
    const z0 = Math.sin(angle) * def.orbit;
    target.set(x, z0 * Math.sin(def.inclination), z0 * Math.cos(def.inclination));
    return;
  }
  const e = def.eccentricity;
  const a = def.semiMajorAu;
  let nu = angle;
  let rAu: number;
  if (anomaly === "mean") {
    let mean = angle;
    if (wrap) {
      mean = angle % (Math.PI * 2);
      if (mean < 0) mean += Math.PI * 2;
    }
    let eccentric = mean + e * Math.sin(mean) * (1 + e * Math.cos(mean));
    for (let step = 0; step < 12; step += 1) {
      const delta = eccentric - e * Math.sin(eccentric) - mean;
      eccentric -= delta / (1 - e * Math.cos(eccentric));
    }
    nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(eccentric / 2), Math.sqrt(1 - e) * Math.cos(eccentric / 2));
    rAu = a * (1 - e * Math.cos(eccentric));
  } else {
    nu = angle;
    rAu = (a * (1 - e * e)) / (1 + e * Math.cos(angle));
  }
  const radius = auToScene(rAu);
  const u = nu + (def.periapsis ?? 0);
  const cosi = Math.cos(def.inclination);
  const sini = Math.sin(def.inclination);
  const node = def.node ?? 0;
  const cosO = Math.cos(node);
  const sinO = Math.sin(node);
  const cosu = Math.cos(u);
  const sinu = Math.sin(u);
  const x = radius * (cosO * cosu - sinO * sinu * cosi);
  const yEcl = radius * (sinO * cosu + cosO * sinu * cosi);
  const zEcl = radius * (sinu * sini);
  target.set(x, zEcl, yEcl);
}

function placeSirius(def: BodyDef) {
  const rt = runtime.get(def.id);
  if (!rt) return;
  writeSiriusOffset(def.id === "sirius-a" ? "a" : "b", rt.angle, siriusOffset);
  rt.position.copy(SIRIUS_BARYCENTER).add(siriusOffset);
}

function place(def: BodyDef) {
  const rt = runtime.get(def.id);
  if (!rt || def.id === "charon") return;
  if (isSiriusBody(def.id)) {
    placeSirius(def);
    return;
  }
  writeOrbitPosition(def, rt.angle, rt.position);
  if (def.id === "pluto") {
    baryTmp.copy(rt.position);
    placeCharon(baryTmp);
    return;
  }
  if (def.anchor && !def.parent) {
    rt.position.add(alphaOrigin);
    return;
  }
  if (!def.parent) return;
  const parent = runtime.get(def.parent);
  if (!parent) return;
  rt.position.add(parent.position);
}

function pushTrail(rt: RuntimeBody, minDistSq: number) {
  const p = rt.position;
  if (rt.trailCount > 0) {
    const i = (rt.trailCount - 1) * 3;
    const dx = p.x - rt.trail[i];
    const dy = p.y - rt.trail[i + 1];
    const dz = p.z - rt.trail[i + 2];
    if (dx * dx + dy * dy + dz * dz < minDistSq) return;
  }
  if (rt.trailCount < TRAIL_MAX) {
    const i = rt.trailCount * 3;
    rt.trail[i] = p.x;
    rt.trail[i + 1] = p.y;
    rt.trail[i + 2] = p.z;
    rt.trailCount += 1;
    return;
  }
  rt.trail.copyWithin(0, 3);
  const i = (TRAIL_MAX - 1) * 3;
  rt.trail[i] = p.x;
  rt.trail[i + 1] = p.y;
  rt.trail[i + 2] = p.z;
}

export function initSim() {
  runtime.clear();
  simDays = 0;
  for (const def of BODIES) {
    runtime.set(def.id, {
      angle: (isSiriusBody(def.id) ? SIRIUS_EPOCH_MEAN_ANOMALY : def.phase) - def.omega * 1.8,
      spin: 0,
      position: new THREE.Vector3(),
      trail: new Float32Array(TRAIL_MAX * 3),
      trailCount: 0,
    });
  }
  const steps = 64;
  const dt = 1.8 / steps;
  for (let step = 0; step < steps; step += 1) {
    for (const def of BODIES) {
      const rt = runtime.get(def.id);
      if (!rt) continue;
      rt.angle += def.omega * dt;
      place(def);
      if (def.orbit > 0) pushTrail(rt, 0);
    }
  }
}

export function stepSim(dt: number, speed: number, paused: boolean) {
  if (paused || speed <= 0) return;
  const step = Math.min(dt, 0.05) * speed;
  simDays += step * DAYS_PER_SECOND;
  for (const def of BODIES) {
    const rt = runtime.get(def.id);
    if (!rt) continue;
    rt.angle += def.omega * step;
    rt.spin += def.spin * step;
    place(def);
    if (def.orbit > 0) pushTrail(rt, 0.0016);
  }
}

export function getBody(id: string) {
  const body = runtime.get(id);
  if (!body) throw new Error(`Missing body ${id}`);
  return body;
}

export function getSimDays() {
  return simDays;
}

export function formatSimDate(days: number) {
  const date = new Date(EPOCH + days * 86400000);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

initSim();
