import * as THREE from "three";
import { ALPHA_CEN_ORIGIN } from "@/lib/solar/bodies";
import { SIRIUS_BARYCENTER } from "@/lib/solar/sirius";

/**
 * Double-precision world space, float32 GPU space.
 *
 * Simulation (`getBody().position`, craft, orbit samples) stays in world units
 * with the Sun at the origin. Each frame the renderer subtracts `renderOrigin`
 * so the focused neighbourhood sits near WebGL float32 zero.
 *
 * Contract for other systems (Alpha Centauri, later stars):
 * 1. Keep writing world positions. Do not bake a pulled-in display distance.
 * 2. Register the system barycentre with `registerOriginAnchor`.
 * 3. Any shader that builds a world position itself (`viewMatrix * orb`) must
 *    subtract `uOrigin` / `originUniform`.
 * 4. The camera rig and OrbitControls run in world space. `FloatingOrigin`
 *    restores that at the start of the frame and converts to render space
 *    before the ray-trace pass.
 */
export const renderOrigin = new THREE.Vector3();
export const originUniform = { value: renderOrigin };

/** Lock onto a stellar anchor once the camera is this close, in scene units. */
export const ORIGIN_LOCK_RADIUS = 180_000;

export type OriginAnchor = {
  id: string;
  position: THREE.Vector3;
};

const sunAnchor: OriginAnchor = { id: "sun", position: new THREE.Vector3() };
const anchors: OriginAnchor[] = [
  sunAnchor,
  { id: "sirius", position: SIRIUS_BARYCENTER },
  { id: "alpha-cen", position: new THREE.Vector3(...ALPHA_CEN_ORIGIN) },
];

export function registerOriginAnchor(id: string, position: THREE.Vector3) {
  const existing = anchors.find((anchor) => anchor.id === id);
  if (existing) {
    existing.position = position;
    return;
  }
  anchors.push({ id, position });
}

export function originAnchors() {
  return anchors;
}

export function chooseRenderOrigin(cameraWorld: THREE.Vector3, target = renderOrigin) {
  let best = sunAnchor.position;
  let bestDist = cameraWorld.distanceTo(best);
  for (const anchor of anchors) {
    if (anchor.id === "sun") continue;
    const dist = cameraWorld.distanceTo(anchor.position);
    if (dist < bestDist && dist < ORIGIN_LOCK_RADIUS) {
      best = anchor.position;
      bestDist = dist;
    }
  }
  target.copy(best);
  return target;
}

export function worldToRender(world: THREE.Vector3, target: THREE.Vector3) {
  return target.copy(world).sub(renderOrigin);
}

export function shiftClippingPlanes(root: THREE.Object3D, origin: THREE.Vector3) {
  if (origin.lengthSq() < 1e-18) return;
  const seen = new Set<THREE.Plane>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const material = mesh.material;
    if (!material) return;
    const list = Array.isArray(material) ? material : [material];
    for (const entry of list) {
      const planes = (entry as THREE.Material & { clippingPlanes?: THREE.Plane[] | null }).clippingPlanes;
      if (!planes) continue;
      for (const plane of planes) {
        if (seen.has(plane)) continue;
        seen.add(plane);
        plane.constant += plane.normal.dot(origin);
      }
    }
  });
}
