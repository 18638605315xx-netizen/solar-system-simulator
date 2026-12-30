import * as THREE from "three";
import { auToScene } from "@/lib/solar/bodies";

/**
 * Sirius AB visual orbit and dynamical masses.
 * Bond et al. 2017, ApJ 840, 70, Tables 4, 5 and 7:
 * P, a, i, Ω, T0, e, ω, parallax, a_A, M_A, M_B.
 * https://doi.org/10.3847/1538-4357/aa6af8
 *
 * Radii and temperatures from the same paper:
 * Sirius A R = 1.7144 R_sun, Teff = 9845 K (after Davis et al. 2011, adjusted to this parallax);
 * Sirius B R = 0.008098 R_sun, Teff = 25369 K.
 */
export const SIRIUS_SOURCE =
  "Bond et al. 2017, ApJ 840, 70 (HST + ground-based astrometry)";

export const SIRIUS_PERIOD_YEARS = 50.1284;
export const SIRIUS_ECCENTRICITY = 0.59142;
export const SIRIUS_RELATIVE_A_ARCSEC = 7.4957;
export const SIRIUS_INCLINATION_DEG = 136.336;
export const SIRIUS_NODE_DEG = 45.4;
export const SIRIUS_PERIAPSIS_DEG = 149.161;
export const SIRIUS_PERIASTRON_YEAR = 1994.5715;
export const SIRIUS_PARALLAX_ARCSEC = 0.3789;
export const SIRIUS_MASS_A = 2.063;
export const SIRIUS_MASS_B = 1.018;
export const SIRIUS_A_A_ARCSEC = 2.4761;

const DEG = Math.PI / 180;
const ECLIPTIC_OBLIQUITY = 23.4392911 * DEG;
const PARSEC_AU = 206264.806;
const JULIAN_YEAR_DAYS = 365.25;
const EPOCH_MS = Date.UTC(2026, 11, 22);

export const SIRIUS_DISTANCE_PC = 1 / SIRIUS_PARALLAX_ARCSEC;
export const SIRIUS_DISTANCE_LY = SIRIUS_DISTANCE_PC * 3.261563777;
export const SIRIUS_TRUE_DISTANCE_AU = SIRIUS_DISTANCE_PC * PARSEC_AU;
export const SIRIUS_RELATIVE_A_AU = SIRIUS_RELATIVE_A_ARCSEC / SIRIUS_PARALLAX_ARCSEC;
export const SIRIUS_A_A_AU = SIRIUS_A_A_ARCSEC / SIRIUS_PARALLAX_ARCSEC;
export const SIRIUS_B_A_AU = SIRIUS_RELATIVE_A_AU - SIRIUS_A_A_AU;
export const SIRIUS_MASS_SUM = SIRIUS_MASS_A + SIRIUS_MASS_B;

/** Same display scale as the Sun: scene radius 1.45 = 1 R_sun. */
export const SIRIUS_A_RADIUS = 1.45 * 1.7144;
/**
 * True white-dwarf radius on the solar display scale is ~0.012, smaller than a pixel
 * beside Sirius A. Enlarged to stay selectable and readable, like the Moon's orbit.
 */
export const SIRIUS_B_RADIUS = 0.22;

export const SIRIUS_A_ID = "sirius-a";
export const SIRIUS_B_ID = "sirius-b";
export const SIRIUS_SYSTEM_ID = "sirius";

/**
 * True distance is ~5.44e5 AU (~3.27e6 scene units). At that range float32
 * ulp is ~0.25, Sirius A/B close-ups facet and shimmer, and 总览 cannot glide
 * back to the solar system in a usable time. 7000 AU sits outside Sedna's
 * aphelion and keeps close-up positions stable, while the binary orbit itself
 * stays at the real AU scale.
 */
export const SIRIUS_PLACED_DISTANCE_AU = 7000;
export const SIRIUS_DISTANCE_PULLED_IN = SIRIUS_PLACED_DISTANCE_AU < SIRIUS_TRUE_DISTANCE_AU * 0.98;

const SIRIUS_RA_DEG = 101.287155;
const SIRIUS_DEC_DEG = -16.716116;

function equatorialToScene(raDeg: number, decDeg: number, target: THREE.Vector3) {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const xEq = Math.cos(dec) * Math.cos(ra);
  const yEq = Math.cos(dec) * Math.sin(ra);
  const zEq = Math.sin(dec);
  const cosE = Math.cos(ECLIPTIC_OBLIQUITY);
  const sinE = Math.sin(ECLIPTIC_OBLIQUITY);
  const xEcl = xEq;
  const yEcl = yEq * cosE + zEq * sinE;
  const zEcl = -yEq * sinE + zEq * cosE;
  target.set(xEcl, zEcl, yEcl);
  return target;
}

const direction = equatorialToScene(SIRIUS_RA_DEG, SIRIUS_DEC_DEG, new THREE.Vector3()).normalize();

export const SIRIUS_BARYCENTER = direction.clone().multiplyScalar(auToScene(SIRIUS_PLACED_DISTANCE_AU));

export function decimalYear(utcMs: number) {
  const date = new Date(utcMs);
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  return year + (utcMs - start) / (end - start);
}

export function siriusMeanAnomaly(simDays: number) {
  const year = decimalYear(EPOCH_MS + simDays * 86400000);
  const turns = (year - SIRIUS_PERIASTRON_YEAR) / SIRIUS_PERIOD_YEARS;
  const wrapped = turns - Math.floor(turns);
  return wrapped * Math.PI * 2;
}

export const SIRIUS_EPOCH_MEAN_ANOMALY = siriusMeanAnomaly(0);

function solveEccentricAnomaly(mean: number, eccentricity: number) {
  let eccentric = mean + eccentricity * Math.sin(mean) * (1 + eccentricity * Math.cos(mean));
  for (let step = 0; step < 12; step += 1) {
    const delta = eccentric - eccentricity * Math.sin(eccentric) - mean;
    eccentric -= delta / (1 - eccentricity * Math.cos(eccentric));
  }
  return eccentric;
}

function rotateOrbit(x: number, y: number, periapsis: number, node: number, inclination: number, target: THREE.Vector3) {
  const cosO = Math.cos(node);
  const sinO = Math.sin(node);
  const cosi = Math.cos(inclination);
  const sini = Math.sin(inclination);
  const cosw = Math.cos(periapsis);
  const sinw = Math.sin(periapsis);
  const x1 = x * cosw - y * sinw;
  const y1 = x * sinw + y * cosw;
  const xEq = x1 * cosO - y1 * sinO * cosi;
  const yEq = x1 * sinO + y1 * cosO * cosi;
  const zEq = y1 * sini;
  const cosE = Math.cos(ECLIPTIC_OBLIQUITY);
  const sinE = Math.sin(ECLIPTIC_OBLIQUITY);
  const xEcl = xEq;
  const yEcl = yEq * cosE + zEq * sinE;
  const zEcl = -yEq * sinE + zEq * cosE;
  target.set(xEcl, zEcl, yEcl);
  return target;
}

export function writeSiriusOffset(
  component: "a" | "b",
  meanAnomaly: number,
  target: THREE.Vector3,
  anomaly: "mean" | "true" = "mean",
) {
  const e = SIRIUS_ECCENTRICITY;
  const semiMajorAu = component === "a" ? SIRIUS_A_A_AU : SIRIUS_B_A_AU;
  let nu: number;
  let radiusAu: number;
  if (anomaly === "mean") {
    let mean = meanAnomaly % (Math.PI * 2);
    if (mean < 0) mean += Math.PI * 2;
    const eccentric = solveEccentricAnomaly(mean, e);
    nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(eccentric / 2), Math.sqrt(1 - e) * Math.cos(eccentric / 2));
    radiusAu = semiMajorAu * (1 - e * Math.cos(eccentric));
  } else {
    nu = meanAnomaly;
    radiusAu = (semiMajorAu * (1 - e * e)) / (1 + e * Math.cos(meanAnomaly));
  }
  const periapsis = (component === "a" ? SIRIUS_PERIAPSIS_DEG + 180 : SIRIUS_PERIAPSIS_DEG) * DEG;
  const radius = auToScene(radiusAu);
  return rotateOrbit(radius * Math.cos(nu), radius * Math.sin(nu), periapsis, SIRIUS_NODE_DEG * DEG, SIRIUS_INCLINATION_DEG * DEG, target);
}

export function isSiriusBody(id: string) {
  return id === SIRIUS_A_ID || id === SIRIUS_B_ID;
}

export function siriusPeriodDays() {
  return SIRIUS_PERIOD_YEARS * JULIAN_YEAR_DAYS;
}
