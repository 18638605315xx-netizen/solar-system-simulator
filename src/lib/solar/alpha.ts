const AU = 6;
const DEG = Math.PI / 180;
const ECLIPTIC_OBLIQUITY = 23.4392911 * DEG;

function auToScene(au: number) {
  return Math.max(au, 0) * AU;
}

/** Shared interstellar scale: 1 ly = 40,000 AU = 240,000 scene units. */
export const INTERSTELLAR_AU_PER_LY = 40_000;
export const INTERSTELLAR_SCENE_PER_LY = INTERSTELLAR_AU_PER_LY * AU;

/** Scene Oort outer edge, from the sampled cloud and HUD copy. */
export const OORT_OUTER_AU = 100_000;

export const ALPHA_CEN_DISTANCE_LY = 4.344;
export const PROXIMA_DISTANCE_LY = 4.2465;
export const ALPHA_CEN_DISTANCE_AU = 173_760;
export const PROXIMA_DISTANCE_AU = 169_860;

const ALPHA_CEN_RA_DEG = (14 + 39 / 60 + 36.494 / 3600) * 15;
const ALPHA_CEN_DEC_DEG = -(60 + 50 / 60 + 2.3737 / 3600);
const PROXIMA_RA_DEG = (14 + 29 / 60 + 42.94853 / 3600) * 15;
const PROXIMA_DEC_DEG = -(62 + 40 / 60 + 46.1631 / 3600);

function equatorialToScene(raDeg: number, decDeg: number): [number, number, number] {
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
  const n = Math.hypot(xEcl, yEcl, zEcl) || 1;
  return [xEcl / n, yEcl / n, zEcl / n];
}

function placeOnSky(raDeg: number, decDeg: number, distanceAu: number): [number, number, number] {
  const dir = equatorialToScene(raDeg, decDeg);
  const range = auToScene(distanceAu);
  return [dir[0] * range, dir[1] * range, dir[2] * range];
}

/** Alpha Centauri AB barycenter outside the Oort cloud, on the real sky direction. */
export const ALPHA_CEN_ORIGIN: [number, number, number] = placeOnSky(
  ALPHA_CEN_RA_DEG,
  ALPHA_CEN_DEC_DEG,
  ALPHA_CEN_DISTANCE_AU,
);

/** Proxima on its real sky direction, outside the Oort cloud. */
export const PROXIMA_ORIGIN: [number, number, number] = placeOnSky(PROXIMA_RA_DEG, PROXIMA_DEC_DEG, PROXIMA_DISTANCE_AU);

export const PROXIMA_FROM_AB_AU = Math.hypot(
  ALPHA_CEN_ORIGIN[0] - PROXIMA_ORIGIN[0],
  ALPHA_CEN_ORIGIN[1] - PROXIMA_ORIGIN[1],
  ALPHA_CEN_ORIGIN[2] - PROXIMA_ORIGIN[2],
) / AU;

export const PROXIMA_D_AU = 0.0289;
export const PROXIMA_B_AU = 0.0485;
export const PROXIMA_C_AU = 1.489;

const PROXIMA_D_ORBIT = auToScene(PROXIMA_D_AU);
const PROXIMA_B_ORBIT = auToScene(PROXIMA_B_AU);

/**
 * Solar-system display radii are enlarged far beyond true AU size.
 * Proxima d/b sit on real AU orbits, so the drawn star and inner planets
 * shrink just enough to stay clear of those orbits. Orbital distances stay true.
 */
export function displayRadius(id: string, authored: number) {
  if (id === "proxima") return Math.min(authored, PROXIMA_D_ORBIT * 0.36);
  if (id === "proxima-d") return Math.min(authored, PROXIMA_D_ORBIT * 0.15);
  if (id === "proxima-b") return Math.min(authored, (PROXIMA_B_ORBIT - PROXIMA_D_ORBIT) * 0.26);
  if (id === "proxima-c") return Math.min(authored, 0.11);
  return authored;
}

export function isProximaSystem(id: string) {
  return id === "proxima" || id === "proxima-b" || id === "proxima-c" || id === "proxima-d";
}

export function isCentauriStar(id: string) {
  return id === "alpha-cen-a" || id === "alpha-cen-b" || id === "proxima";
}

export function proximaFocusFrame(id: string, authored: number) {
  if (id === "proxima") return Math.max(PROXIMA_B_ORBIT * 4.2, 1.25);
  if (id === "proxima-d") return 0.15;
  if (id === "proxima-b") return 0.2;
  if (id === "proxima-c") return 0.52;
  return authored;
}
