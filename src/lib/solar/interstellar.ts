/**
 * Shared interstellar display scale for every nearby star system.
 *
 * Planet and binary-orbit distances stay on the solar-system rule `1 AU = 6`
 * scene units. Interstellar barycentres use this compressed light-year scale
 * so systems sit outside the Oort cloud (~100,000 AU) without putting the
 * camera so far out that other systems disappear.
 *
 * 1 ly = 40,000 AU = 240,000 scene units.
 * Alpha Centauri can reuse `lyToInterstellarAu` / `lyToInterstellarScene`.
 */
export const AU_SCENE = 6;
export const INTERSTELLAR_AU_PER_LY = 40_000;
export const INTERSTELLAR_SCENE_PER_LY = INTERSTELLAR_AU_PER_LY * AU_SCENE;

export function lyToInterstellarAu(lightYears: number) {
  return lightYears * INTERSTELLAR_AU_PER_LY;
}

export function lyToInterstellarScene(lightYears: number) {
  return lyToInterstellarAu(lightYears) * AU_SCENE;
}
