import * as THREE from "three";

/**
 * World simulation stays in JS float64. Before GPU upload, the camera becomes
 * the render origin so mesh, orbit, trail and ray-trace coordinates stay near 0.
 * The same path works for the solar system, Alpha Centauri, Sirius, or any later star.
 *
 * Wheel zoom and drag happen after the camera is restored to world space, so the
 * next frame must record those changes instead of snapping back to the previous pose.
 */
export const worldCameraPosition = new THREE.Vector3();
export const worldCameraTarget = new THREE.Vector3();
export const renderOrigin = new THREE.Vector3();
export const originUniform = { value: renderOrigin };

const scratch = new THREE.Vector3();
let cameraInRenderSpace = false;

type OrbitLike = {
  target: THREE.Vector3;
};

export function markFloatWorld(object: THREE.Object3D) {
  object.userData.floatWorld = true;
  return object;
}

export function copyToRender(world: THREE.Vector3, target: THREE.Vector3) {
  return target.set(world.x - renderOrigin.x, world.y - renderOrigin.y, world.z - renderOrigin.z);
}

export function writeRenderPosition(object: THREE.Object3D, world: THREE.Vector3) {
  object.position.set(world.x - renderOrigin.x, world.y - renderOrigin.y, world.z - renderOrigin.z);
}

export function restoreWorldCamera(camera: THREE.Camera, controls: OrbitLike | null) {
  camera.position.copy(worldCameraPosition);
  if (controls) controls.target.copy(worldCameraTarget);
  camera.updateMatrixWorld();
  cameraInRenderSpace = false;
}

/** Keep wheel/drag changes made while the camera is already back in world space. */
export function syncWorldCamera(camera: THREE.Camera, controls: OrbitLike | null) {
  if (cameraInRenderSpace) {
    restoreWorldCamera(camera, controls);
    return;
  }
  worldCameraPosition.copy(camera.position);
  if (controls) worldCameraTarget.copy(controls.target);
}

export function applyFloatingOrigin(scene: THREE.Scene, camera: THREE.Camera, controls: OrbitLike | null) {
  worldCameraPosition.copy(camera.position);
  if (controls) worldCameraTarget.copy(controls.target);
  else worldCameraTarget.set(0, 0, 0);
  renderOrigin.copy(worldCameraPosition);
  cameraInRenderSpace = true;

  scene.traverse((object) => {
    if (!object.userData.floatWorld) return;
    object.position.x -= renderOrigin.x;
    object.position.y -= renderOrigin.y;
    object.position.z -= renderOrigin.z;
  });

  camera.position.set(0, 0, 0);
  if (controls) {
    controls.target.set(
      worldCameraTarget.x - renderOrigin.x,
      worldCameraTarget.y - renderOrigin.y,
      worldCameraTarget.z - renderOrigin.z,
    );
  }
  camera.updateMatrixWorld();
}

export function shiftClipPlane(plane: THREE.Plane) {
  scratch.copy(renderOrigin);
  plane.constant += plane.normal.dot(scratch);
}

/** Move world-space clipping planes into the current render origin. */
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
