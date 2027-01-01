import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Suspense, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { ALPHA_CEN_ORIGIN, auToScene, BODIES, BODY_BY_ID, MARS_OMEGA, type BodyDef } from "@/lib/solar/bodies";
import { displayRadius, isCentauriStar, isProximaSystem, proximaFocusFrame } from "@/lib/solar/alpha";
import {
  applyFloatingOrigin,
  copyToRender,
  markFloatWorld,
  originUniform,
  renderOrigin,
  restoreWorldCamera,
  syncWorldCamera,
  worldCameraPosition,
} from "@/lib/solar/origin";
import { formatSimDate, getBody, getSimDays, stepSim, TRAIL_MAX, writeOrbitPosition } from "@/lib/solar/sim";
import { stepCraft, CRAFTS, craftPosition, craftApproach, isCraft, isCraftGroup } from "@/lib/solar/satellites";
import { useSolar } from "@/lib/solar/store";
import { INTERIORS, type InteriorLayer } from "@/lib/solar/interiors";
import { getMatterTextures, hotMatter, tintedMatter } from "@/lib/solar/matter";
import { useSceneReady } from "@/lib/solar/ready";
import { lowPowerDevice, makeSaturnRingGeometry, SKY_URL, textureUrl, usePlanetTextures, type PlanetTextures } from "@/lib/solar/textures";
import { KuiperBelt, OortCloud } from "@/components/solar/outer";
import { EarthFleet } from "@/components/solar/satellites";
import { RealtimeRaytrace, SCENE_FAR, StructureLayer, isAnalyticBody, SKY_ROTATION } from "@/components/solar/raytrace";
import { SiriusGlow, SiriusOrbits, SiriusSurface } from "@/components/solar/sirius";
import {
  SIRIUS_BARYCENTER,
  SIRIUS_B_A_AU,
  SIRIUS_ECCENTRICITY,
  SIRIUS_SYSTEM_ID,
  isSiriusBody,
} from "@/lib/solar/sirius";

const TextureContext = createContext<PlanetTextures | null>(null);

function useTextures() {
  const textures = useContext(TextureContext);
  if (!textures) throw new Error("Textures missing");
  return textures;
}

function Simulator() {
  const carry = useRef(0);
  const lastLabel = useRef("2026.12.22");

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const state = useSolar.getState();
    stepSim(dt, state.speed, state.paused);
    stepCraft(dt, state.speed, state.paused);
    carry.current += dt;
    if (carry.current < 0.25) return;
    carry.current = 0;
    const label = formatSimDate(getSimDays());
    if (label === lastLabel.current) return;
    lastLabel.current = label;
    useSolar.setState({ dateLabel: label });
  });

  return null;
}

const NEPTUNE_REACH = 30.1 * 6 * 1.14;
const PLUTO_OBLIQUITY = 122.5 * Math.PI / 180;
const PLUTO_POLE = new THREE.Quaternion().setFromUnitVectors(
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -Math.cos(PLUTO_OBLIQUITY), Math.sin(PLUTO_OBLIQUITY)).normalize(),
);
const kuiperAnchor = new THREE.Vector3(150, 36, 220);
const oortAnchor = new THREE.Vector3(320000, 150000, 60000);

function framePose(reach: number, eyeSeed: THREE.Vector3, fill = 0.9) {
  const narrow = window.innerWidth < 800;
  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const halfH = Math.tan((46 * Math.PI) / 180 / 2);
  const halfW = halfH * (w / h);
  const padTop = 76;
  const padLeft = narrow ? 12 : 20;
  const padRight = narrow ? 12 : Math.min(400, w * 0.34);
  const padBottom = narrow ? h * 0.48 : 24;
  const freeW = Math.max(140, w - padLeft - padRight);
  const freeH = Math.max(140, h - padTop - padBottom);
  const ndcX = ((padLeft + freeW / 2) / w) * 2 - 1;
  const ndcY = -(((padTop + freeH / 2) / h) * 2 - 1);
  const dist = Math.max(reach / (halfW * (freeW / w) * fill), reach / (halfH * (freeH / h) * fill));
  const eye = eyeSeed.clone().normalize();
  const look = eye.clone().negate();
  const right = new THREE.Vector3().crossVectors(look, new THREE.Vector3(0, 1, 0)).normalize();
  const camUp = new THREE.Vector3().crossVectors(right, look).normalize();
  const target = new THREE.Vector3()
    .addScaledVector(right, -ndcX * dist * halfW)
    .addScaledVector(camUp, -ndcY * dist * halfH);
  const cam = eye.multiplyScalar(dist).add(target);
  return {
    cam: [cam.x, cam.y, cam.z] as const,
    target: [target.x, target.y, target.z] as const,
  };
}

function overviewPose() {
  return framePose(NEPTUNE_REACH, new THREE.Vector3(0.18, 0.42, 1));
}

function innerPose() {
  return framePose(1.78 * 6, new THREE.Vector3(0.16, 0.58, 1), 0.84);
}

function currentOverviewPose() {
  return useSolar.getState().viewMode === "inner" ? innerPose() : overviewPose();
}

const followAim = new THREE.Vector3();
const followLook = new THREE.Vector3();
const followRight = new THREE.Vector3();
const followUp = new THREE.Vector3();
const FOLLOW_UP = new THREE.Vector3(0, 1, 0);

function mobileFollowScale() {
  if (typeof window === "undefined" || window.innerWidth >= 800) return 1;
  const h = Math.max(window.innerHeight, 1);
  const detail = document.querySelector(".detail-float");
  const dock = document.querySelector(".dock");
  const limit = detail?.getBoundingClientRect().top ?? dock?.getBoundingClientRect().top ?? h * 0.52;
  const freeH = Math.max(88, limit - 116);
  const fill = freeH / h;
  return fill < 0.46 ? 0.46 / Math.max(fill, 0.14) : 1;
}

function aimFollow(camera: THREE.Camera, focus: THREE.Vector3, offset: THREE.Vector3) {
  followAim.copy(focus);
  if (typeof window === "undefined" || window.innerWidth >= 800) return followAim;
  const h = Math.max(window.innerHeight, 1);
  const detail = document.querySelector(".detail-float");
  const dock = document.querySelector(".dock");
  const padTop = 108;
  const limit = detail?.getBoundingClientRect().top ?? dock?.getBoundingClientRect().top ?? h * 0.52;
  const padBottom = Math.max(12, h - limit + 8);
  const freeH = Math.max(88, h - padTop - padBottom);
  const ndcY = -(((padTop + freeH / 2) / h) * 2 - 1);
  const persp = camera as THREE.PerspectiveCamera;
  const fov = persp.isPerspectiveCamera ? persp.fov : 46;
  const halfH = Math.tan((fov * Math.PI) / 180 / 2);
  const dist = Math.max(offset.length(), 0.001);
  followLook.copy(offset).multiplyScalar(-1).normalize();
  followRight.crossVectors(followLook, FOLLOW_UP);
  if (followRight.lengthSq() < 1e-8) followRight.set(1, 0, 0);
  else followRight.normalize();
  followUp.crossVectors(followRight, followLook).normalize();
  followAim.addScaledVector(followUp, -ndcY * dist * halfH);
  return followAim;
}

function smootherstep(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function hopDuration(distance: number) {
  if (!(distance > 140)) return 1.4;
  const span = Math.log(distance / 140) / Math.log(2_800_000 / 140);
  return 1.4 + (2.6 - 1.4) * THREE.MathUtils.clamp(span, 0, 1);
}

const flightStartOff = new THREE.Vector3();
const flightEndOff = new THREE.Vector3();
const flightDir = new THREE.Vector3();

type Flight = {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
};

function beginFlight(flight: Flight, camera: THREE.Camera, controls: OrbitLike, destPos: THREE.Vector3) {
  flight.active = true;
  flight.elapsed = 0;
  flight.duration = hopDuration(camera.position.distanceTo(destPos));
  flight.startPos.copy(camera.position);
  flight.startTarget.copy(controls.target);
}

/** Ease from the recorded pose to the live destination. At t = 1 the pose matches follow exactly. */
function stepFlight(
  flight: Flight,
  camera: THREE.Camera,
  controls: OrbitLike,
  destPos: THREE.Vector3,
  destTarget: THREE.Vector3,
  dt: number,
) {
  flight.elapsed += dt;
  const u = smootherstep(flight.elapsed / Math.max(flight.duration, 0.001));
  controls.target.lerpVectors(flight.startTarget, destTarget, u);
  flightStartOff.copy(flight.startPos).sub(flight.startTarget);
  flightEndOff.copy(destPos).sub(destTarget);
  const startDist = Math.max(flightStartOff.length(), 1e-4);
  const endDist = Math.max(flightEndOff.length(), 1e-4);
  flightStartOff.multiplyScalar(1 / startDist);
  flightEndOff.multiplyScalar(1 / endDist);
  flightDir.copy(flightStartOff).lerp(flightEndOff, u);
  if (flightDir.lengthSq() < 1e-8) flightDir.copy(flightEndOff);
  else flightDir.normalize();
  const dist = Math.exp(Math.log(startDist) * (1 - u) + Math.log(endDist) * u);
  camera.position.copy(controls.target).addScaledVector(flightDir, dist);
  camera.lookAt(controls.target);
  const floor = controls.minDistance;
  controls.minDistance = 0.02;
  controls.update();
  controls.minDistance = floor;
  if (flight.elapsed >= flight.duration) {
    camera.position.copy(destPos);
    controls.target.copy(destTarget);
    camera.lookAt(controls.target);
    controls.minDistance = 0.02;
    controls.update();
    controls.minDistance = floor;
    flight.active = false;
  }
}

function holdFollow(camera: THREE.Camera, controls: OrbitLike, destPos: THREE.Vector3, destTarget: THREE.Vector3) {
  camera.position.copy(destPos);
  controls.target.copy(destTarget);
  const floor = controls.minDistance;
  controls.minDistance = 0.02;
  controls.update();
  controls.minDistance = floor;
}

type OrbitLike = {
  target: THREE.Vector3;
  update: () => void;
  minDistance: number;
};

function regionPose(id: "kuiper" | "oort") {
  if (id === "kuiper") return framePose(96 * 6, new THREE.Vector3(0.16, 1.15, 1), 0.88);
  return framePose(118000 * 6, new THREE.Vector3(0.62, 0.78, 1), 0.84);
}

function siriusSystemPose() {
  const reach = auToScene(SIRIUS_B_A_AU * (1 + SIRIUS_ECCENTRICITY)) + 8;
  const pose = framePose(reach, new THREE.Vector3(0.28, 0.62, 1), 0.86);
  return {
    cam: [pose.cam[0] + SIRIUS_BARYCENTER.x, pose.cam[1] + SIRIUS_BARYCENTER.y, pose.cam[2] + SIRIUS_BARYCENTER.z] as const,
    target: [SIRIUS_BARYCENTER.x, SIRIUS_BARYCENTER.y, SIRIUS_BARYCENTER.z] as const,
  };
}

function CameraRig() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitLike | null;
  const gl = useThree((s) => s.gl);
  const ideal = useRef(new THREE.Vector3());
  const desired = useRef(new THREE.Vector3());
  const homeCam = useRef(new THREE.Vector3(80, 220, 420));
  const homeTarget = useRef(new THREE.Vector3());
  const booted = useRef(false);
  const lastToken = useRef(0);
  const followId = useRef<string | null>(null);
  const glide = useRef(false);
  const flight = useRef<Flight>({
    active: false,
    elapsed: 0,
    duration: 1.4,
    startPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
  });
  const beltFocus = useRef(new THREE.Vector3(2.7 * 6, 0.35, 0));

  useEffect(() => {
    const el = gl.domElement;
    let down = false;
    let moved = false;
    let x = 0;
    let y = 0;
    const onDown = (event: PointerEvent) => {
      down = true;
      moved = false;
      x = event.clientX;
      y = event.clientY;
    };
    const onMove = (event: PointerEvent) => {
      if (!down || moved) return;
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      if (dx * dx + dy * dy > 25) {
        moved = true;
        useSolar.getState().releaseCamera();
        flight.current.active = false;
        glide.current = false;
      }
    };
    const onUp = () => {
      down = false;
    };
    const onWheel = () => {
      useSolar.getState().releaseCamera();
      flight.current.active = false;
      glide.current = false;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
    };
  }, [gl]);

  useFrame((_, raw) => {
    if (!controls) return;
    // A close Proxima framing uses a smaller floor. Raising it before the
    // flight starts lets OrbitControls yank the camera on the first frame.
    controls.minDistance = flight.current.active ? 0.02 : 0.55;
    const dt = Math.min(raw, 0.25);
    const state = useSolar.getState();

    if (!booted.current) {
      booted.current = true;
      const pose = currentOverviewPose();
      homeCam.current.set(pose.cam[0], pose.cam[1], pose.cam[2]);
      homeTarget.current.set(pose.target[0], pose.target[1], pose.target[2]);
      camera.position.copy(homeCam.current);
      controls.target.copy(homeTarget.current);
      camera.lookAt(controls.target);
      controls.update();
    }

    if (state.overviewToken !== lastToken.current) {
      lastToken.current = state.overviewToken;
      glide.current = true;
      followId.current = null;
      const pose = currentOverviewPose();
      homeCam.current.set(pose.cam[0], pose.cam[1], pose.cam[2]);
      homeTarget.current.set(pose.target[0], pose.target[1], pose.target[2]);
      beginFlight(flight.current, camera, controls, homeCam.current);
    }

    const flyOrHold = (destPos: THREE.Vector3, destTarget: THREE.Vector3) => {
      if (flight.current.active) stepFlight(flight.current, camera, controls, destPos, destTarget, dt);
      else holdFollow(camera, controls, destPos, destTarget);
    };

    if (state.following && state.selectedId && isCraft(state.selectedId)) {
      const focus = craftPosition(state.selectedId);
      const approach = craftApproach(state.selectedId);
      controls.minDistance = 0.02;
      glide.current = false;
      if (state.selectedId === "jwst") {
        ideal.current.copy(getBody("earth").position).normalize();
        desired.current.set(0, 1, 0).cross(ideal.current);
        if (desired.current.lengthSq() < 1e-6) desired.current.set(1, 0, 0);
        desired.current.normalize();
        ideal.current.multiplyScalar(0.78).addScaledVector(desired.current, 0.46);
        ideal.current.y += 0.24;
      } else {
        ideal.current.set(0.42, 0.58, 0.9);
      }
      ideal.current.normalize().multiplyScalar(approach * mobileFollowScale());
      const aim = aimFollow(camera, focus, ideal.current);
      desired.current.copy(aim).add(ideal.current);
      if (followId.current !== state.selectedId) {
        followId.current = state.selectedId;
        beginFlight(flight.current, camera, controls, desired.current);
      }
      flyOrHold(desired.current, aim);
      return;
    }

    if (state.following && state.selectedId && isCraftGroup(state.selectedId)) {
      const focus = getBody("earth").position;
      glide.current = false;
      ideal.current.set(0.36, 0.56, 1).normalize().multiplyScalar(1.35 * mobileFollowScale());
      const aim = aimFollow(camera, focus, ideal.current);
      desired.current.copy(aim).add(ideal.current);
      if (followId.current !== state.selectedId) {
        followId.current = state.selectedId;
        beginFlight(flight.current, camera, controls, desired.current);
      }
      flyOrHold(desired.current, aim);
      return;
    }

    if (state.following && state.selectedId === "belt") {
      const focus = beltFocus.current;
      glide.current = false;
      ideal.current.set(0.15, 2.6, 6.4).multiplyScalar(mobileFollowScale());
      const aim = aimFollow(camera, focus, ideal.current);
      desired.current.copy(aim).add(ideal.current);
      if (followId.current !== "belt") {
        followId.current = "belt";
        beginFlight(flight.current, camera, controls, desired.current);
      }
      flyOrHold(desired.current, aim);
      return;
    }

    if (state.following && (state.selectedId === "kuiper" || state.selectedId === "oort" || state.selectedId === SIRIUS_SYSTEM_ID)) {
      const pose = state.selectedId === SIRIUS_SYSTEM_ID ? siriusSystemPose() : regionPose(state.selectedId);
      glide.current = false;
      const regionCam = desired.current.set(pose.cam[0], pose.cam[1], pose.cam[2]);
      const regionTarget = ideal.current.set(pose.target[0], pose.target[1], pose.target[2]);
      if (followId.current !== state.selectedId) {
        followId.current = state.selectedId;
        beginFlight(flight.current, camera, controls, regionCam);
      }
      flyOrHold(regionCam, regionTarget);
      return;
    }

    if (state.following && state.selectedId) {
      const def = BODY_BY_ID[state.selectedId];
      const rt = getBody(state.selectedId);
      glide.current = false;
      const shown = displayRadius(def.id, def.radius);
      const reach = proximaFocusFrame(def.id, def.frame) * (state.showInterior ? 0.68 : 1) * mobileFollowScale();
      controls.minDistance = flight.current.active ? 0.02 : isProximaSystem(def.id) ? Math.max(shown * 1.45, 0.035) : 0.55;
      if (def.parent === "proxima") {
        const star = getBody("proxima").position;
        followLook.copy(star).sub(rt.position);
        if (followLook.lengthSq() < 1e-8) followLook.set(0.36, 0.56, 1);
        followLook.normalize();
        followRight.crossVectors(followLook, FOLLOW_UP);
        if (followRight.lengthSq() < 1e-8) followRight.set(1, 0, 0);
        else followRight.normalize();
        ideal.current.copy(followLook).multiplyScalar(0.42).addScaledVector(followRight, 0.78);
        ideal.current.y += 0.28;
        ideal.current.normalize().multiplyScalar(reach);
      } else {
        ideal.current.set(0.36, 0.56, 1).normalize().multiplyScalar(reach);
      }
      const minLen = shown < 0.08 ? shown * 2.8 : shown * 1.85 + 0.35;
      if (ideal.current.length() < minLen) ideal.current.setLength(minLen);
      const aim = aimFollow(camera, rt.position, ideal.current);
      desired.current.copy(aim).add(ideal.current);
      if (followId.current !== state.selectedId) {
        followId.current = state.selectedId;
        beginFlight(flight.current, camera, controls, desired.current);
      }
      flyOrHold(desired.current, aim);
      return;
    }

    followId.current = null;
    if (!glide.current) {
      flight.current.active = false;
      return;
    }
    if (!flight.current.active) beginFlight(flight.current, camera, controls, homeCam.current);
    stepFlight(flight.current, camera, controls, homeCam.current, homeTarget.current, dt);
    if (!flight.current.active) glide.current = false;
  });

  return null;
}

function galacticStars(count: number, band: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const radius = 8600000;
  for (let i = 0; i < count; i += 1) {
    const lon = Math.random() * Math.PI * 2;
    const lat =
      Math.random() < band
        ? Math.max(-1.2, Math.min(1.2, Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(Math.PI * 2 * Math.random()) * 0.16))
        : Math.asin(Math.random() * 2 - 1);
    const cl = Math.cos(lat);
    positions[i * 3] = Math.cos(lon) * cl * radius;
    positions[i * 3 + 1] = Math.sin(lat) * radius;
    positions[i * 3 + 2] = Math.sin(lon) * cl * radius;
    const roll = Math.random();
    const color = roll < 0.12 ? [0.66, 0.78, 1] : roll < 0.64 ? [0.94, 0.95, 0.98] : roll < 0.9 ? [1, 0.9, 0.74] : [1, 0.66, 0.45];
    colors[i * 3] = color[0];
    colors[i * 3 + 1] = color[1];
    colors[i * 3 + 2] = color[2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function starSprite() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const map = new THREE.CanvasTexture(canvas);
  if (!ctx) return map;
  const image = ctx.createImageData(size, size);
  const pix = image.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const d = Math.hypot(dx, dy) * 2;
      const alpha = d <= 0.42 ? 1 : d < 0.5 ? 1 - (d - 0.42) / 0.08 : 0;
      const index = (y * size + x) * 4;
      pix[index] = 255;
      pix[index + 1] = 255;
      pix[index + 2] = 255;
      pix[index + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  map.needsUpdate = true;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.colorSpace = THREE.NoColorSpace;
  return map;
}

function Sky() {
  const map = useLoader(THREE.TextureLoader, SKY_URL);
  const sprite = useMemo(() => starSprite(), []);
  const fine = useMemo(() => galacticStars(lowPowerDevice ? 1800 : 4200, 0.76), []);
  const bright = useMemo(() => galacticStars(lowPowerDevice ? 220 : 480, 0.86), []);

  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = 1;
    map.needsUpdate = true;
  }, [map]);

  useEffect(
    () => () => {
      fine.dispose();
      bright.dispose();
      sprite.dispose();
      map.dispose();
    },
    [fine, bright, sprite, map],
  );

  return (
    <group rotation={SKY_ROTATION}>
      <mesh frustumCulled={false} renderOrder={-2}>
        <sphereGeometry args={[48_000_000, lowPowerDevice ? 64 : 192, lowPowerDevice ? 32 : 96]} />
        <meshBasicMaterial map={map} side={THREE.BackSide} depthWrite={false} depthTest={false} toneMapped={false} />
      </mesh>
      <points geometry={fine} frustumCulled={false} renderOrder={-1}>
        <pointsMaterial map={sprite} vertexColors size={1.7} sizeAttenuation={false} depthWrite={false} transparent opacity={0.95} toneMapped={false} />
      </points>
      <points geometry={bright} frustumCulled={false} renderOrder={-1}>
        <pointsMaterial map={sprite} vertexColors size={2.4} sizeAttenuation={false} depthWrite={false} transparent opacity={1} toneMapped={false} />
      </points>
    </group>
  );
}

function makeOrbit(def: BodyDef) {
  const points: THREE.Vector3[] = [];
  const segments = def.parent === "proxima" ? 256 : def.eccentricity ? (def.eccentricity > 0.7 ? 720 : 360) : 192;
  const sample = new THREE.Vector3();
  for (let i = 0; i <= segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    if (def.eccentricity) writeOrbitPosition(def, angle, sample, "true");
    else {
      const x = Math.cos(angle) * def.orbit;
      const z0 = Math.sin(angle) * def.orbit;
      sample.set(x, z0 * Math.sin(def.inclination), z0 * Math.cos(def.inclination));
    }
    points.push(sample.clone());
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const named = def.id === "vesta" || def.id === "pallas" || def.id === "hygiea" || def.id === "juno" || def.id === "psyche";
  const tinted = named || def.kind === "矮行星" || def.kind === "分离天体" || def.id === "charon";
  const neo = def.kind === "近地天体";
  const material = new THREE.LineBasicMaterial({
    color: neo ? "#e2b15a" : tinted ? def.trail : def.eccentricity ? "#d5e2f0" : "#d5deea",
    transparent: true,
    opacity: def.parent ? 0.55 : neo ? 0.9 : def.kind === "分离天体" ? 0.34 : tinted ? 0.72 : def.eccentricity ? 0.5 : 0.62,
  });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  line.userData.neo = neo;
  line.userData.bodyId = def.id;
  if (def.anchor) line.position.set(def.anchor[0], def.anchor[1], def.anchor[2]);
  markFloatWorld(line);
  return line;
}

function OrbitLines() {
  const show = useSolar((s) => s.showOrbits);
  const lines = useMemo(() => BODIES.filter((body) => body.orbit > 0 && !body.parent && !isSiriusBody(body.id)).map((body) => makeOrbit(body)), []);
  const satellites = useMemo(
    () =>
      BODIES.filter((body) => body.parent && body.orbit > 0).map((body) => ({
        id: body.id,
        parent: body.parent as string,
        line: makeOrbit(body),
      })),
    [],
  );
  const bary = useRef(new THREE.Vector3());

  useEffect(
    () => () => {
      for (const line of lines) {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
      for (const sat of satellites) {
        sat.line.geometry.dispose();
        (sat.line.material as THREE.Material).dispose();
      }
    },
    [lines, satellites],
  );

  useFrame(() => {
    const raytrace = useSolar.getState().raytrace;
    for (const sat of satellites) {
      if (sat.id === "charon") {
        const pluto = getBody("pluto").position;
        const charon = getBody("charon").position;
        bary.current.copy(pluto).multiplyScalar(8.216).add(charon).multiplyScalar(1 / 9.216);
        sat.line.position.copy(bary.current);
      } else sat.line.position.copy(getBody(sat.parent).position);
      markFloatWorld(sat.line);
    }
    for (const line of lines) {
      const def = BODY_BY_ID[line.userData.bodyId as string];
      if (def?.anchor) line.position.set(def.anchor[0], def.anchor[1], def.anchor[2]);
      else line.position.set(0, 0, 0);
      if (line.userData.neo) line.visible = !raytrace;
    }
  });

  if (!show) return null;
  return (
    <StructureLayer>
      {lines.map((line) => (
        <primitive key={line.uuid} object={line} />
      ))}
      {satellites.map((sat) => (
        <primitive key={sat.id} object={sat.line} />
      ))}
    </StructureLayer>
  );
}

function Trail({ def }: { def: BodyDef }) {
  const show = useSolar((s) => s.showTrails);
  const line = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((TRAIL_MAX + 1) * 3), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array((TRAIL_MAX + 1) * 3), 3));
    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Line(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  const tint = useMemo(() => new THREE.Color(def.trail), [def.trail]);

  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );

  useFrame(() => {
    if (!show) return;
    const rt = getBody(def.id);
    const position = line.geometry.getAttribute("position") as THREE.BufferAttribute;
    const color = line.geometry.getAttribute("color") as THREE.BufferAttribute;
    const count = rt.trailCount;
    const pos = position.array as Float32Array;
    if (count > 0) {
      for (let i = 0; i < count; i += 1) {
        pos[i * 3] = rt.trail[i * 3] - renderOrigin.x;
        pos[i * 3 + 1] = rt.trail[i * 3 + 1] - renderOrigin.y;
        pos[i * 3 + 2] = rt.trail[i * 3 + 2] - renderOrigin.z;
      }
    }
    pos[count * 3] = rt.position.x - renderOrigin.x;
    pos[count * 3 + 1] = rt.position.y - renderOrigin.y;
    pos[count * 3 + 2] = rt.position.z - renderOrigin.z;
    const draw = count + 1;
    const last = Math.max(1, draw - 1);
    for (let i = 0; i < draw; i += 1) {
      const fade = i / last;
      color.setXYZ(i, tint.r * fade, tint.g * fade, tint.b * fade);
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
    line.geometry.setDrawRange(0, draw);
  }, 60);

  if (!show || def.orbit === 0) return null;
  return <primitive object={line} />;
}

function EarthSurface({
  day,
  night,
  rough,
  clip,
}: {
  day: THREE.Texture;
  night: THREE.Texture;
  rough: THREE.Texture;
  clip?: THREE.Plane;
}) {
  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: day,
      roughnessMap: rough,
      roughness: 1,
      metalness: 0.06,
      side: clip ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (clip) {
      mat.clippingPlanes = [clip];
      mat.clipShadows = true;
    }
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.nightMap = { value: night };
      shader.fragmentShader = `uniform sampler2D nightMap;\n${shader.fragmentShader.replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        {
          vec3 nightColor = texture2D(nightMap, vMapUv).rgb;
          float lit = clamp(length(reflectedLight.directDiffuse), 0.0, 1.0);
          float darkness = 1.0 - smoothstep(0.04, 0.5, lit);
          reflectedLight.indirectDiffuse += nightColor * darkness * 1.4;
          float oceanRough = texture2D(roughnessMap, vRoughnessMapUv).g;
          float ocean = 1.0 - smoothstep(0.12, 0.42, oceanRough);
          reflectedLight.directSpecular += vec3(0.55, 0.68, 0.82) * ocean * lit * 0.35;
        }`,
      )}`;
    };
    return mat;
  }, [day, night, rough, clip]);

  useEffect(() => () => material.dispose(), [material]);

  return <primitive object={material} attach="material" />;
}

const SOLAR_PERIOD = 52;
const ACTIVE_LAT = 0.18;
const ACTIVE_LON = 0.04;

const POINT_VERT = `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 color;
  varying float vAlpha;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying vec3 vSun;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vAlpha = aAlpha;
    vColor = color;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vSun = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * (18.0 / max(-mv.z, 0.2)), 0.5, 1.6);
    #include <logdepthbuf_vertex>
  }
`;

const POINT_FRAG = `
  varying float vAlpha;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying vec3 vSun;
  uniform float uRadius;
  uniform float uHideDisk;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    if (uHideDisk > 0.5) {
      vec3 rel = vWorld - vSun;
      vec3 toCam = cameraPosition - vSun;
      vec3 view = toCam / max(length(toCam), 0.0001);
      float along = dot(rel, view);
      float rho = length(rel - view * along);
      if (rho < uRadius * 0.99 && along > 0.0) discard;
    }
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float grain = pow(1.0 - smoothstep(0.0, 0.5, d), 1.8);
    gl_FragColor = vec4(vColor, vAlpha * grain);
  }
`;

function pointMaterial(radius: number, blending: THREE.Blending, hideDisk: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
    uniforms: { uRadius: { value: radius }, uHideDisk: { value: hideDisk ? 1 : 0 } },
    vertexShader: POINT_VERT,
    fragmentShader: POINT_FRAG,
  });
}

function makePoints(count: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const alphas = new Float32Array(count);
  const sizes = new Float32Array(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  return { positions, colors, alphas, sizes, geometry, count };
}

function gauss() {
  const u = Math.max(1e-4, Math.random());
  return Math.max(-2.2, Math.min(2.2, Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * Math.random())));
}

function dirOf(lat: number, lon: number, target: THREE.Vector3) {
  const cl = Math.cos(lat);
  target.set(Math.cos(lon) * cl, Math.sin(lat), Math.sin(lon) * cl);
}

function sideOf(dir: THREE.Vector3, target: THREE.Vector3) {
  const up = Math.abs(dir.y) > 0.85 ? _xAxis : _yAxis;
  target.crossVectors(dir, up).normalize();
}

const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);

function putPoint(
  cloud: ReturnType<typeof makePoints>,
  index: number,
  point: THREE.Vector3,
  rgb: [number, number, number],
  alpha: number,
  size: number,
) {
  const o = index * 3;
  cloud.positions[o] = point.x;
  cloud.positions[o + 1] = point.y;
  cloud.positions[o + 2] = point.z;
  cloud.colors[o] = rgb[0];
  cloud.colors[o + 1] = rgb[1];
  cloud.colors[o + 2] = rgb[2];
  cloud.alphas[index] = alpha;
  cloud.sizes[index] = size;
}

type SolarLoop = {
  lat: number;
  lon: number;
  span: number;
  height: number;
  shear: number;
  width: number;
  tilt: number;
};

const QUIET_LOOPS: SolarLoop[] = [
  { lat: 0.46, lon: 0.2, span: 0.42, height: 0.07, shear: 0.14, width: 0.028, tilt: 0.4 },
  { lat: -0.28, lon: 0.85, span: 0.22, height: 0.07, shear: -0.06, width: 0.026, tilt: 0.2 },
  { lat: 0.15, lon: 1.7, span: 0.36, height: 0.08, shear: -0.22, width: 0.024, tilt: 1.0 },
  { lat: -0.62, lon: 2.45, span: 0.3, height: 0.09, shear: 0.18, width: 0.028, tilt: -0.5 },
  { lat: 1.05, lon: 3.2, span: 0.34, height: 0.06, shear: 0.02, width: 0.024, tilt: 0.1 },
  { lat: -0.18, lon: 3.9, span: 0.16, height: 0.048, shear: 0.05, width: 0.02, tilt: 0.6 },
  { lat: -0.22, lon: 4.08, span: 0.13, height: 0.04, shear: -0.04, width: 0.018, tilt: -0.2 },
  { lat: 0.58, lon: 4.8, span: 0.26, height: 0.08, shear: 0.12, width: 0.026, tilt: 0.35 },
  { lat: -0.9, lon: 5.5, span: 0.24, height: 0.055, shear: -0.03, width: 0.022, tilt: 0.15 },
];

const ARCADE_LOOPS: SolarLoop[] = [0, 1, 2, 3, 4].map((index) => ({
  lat: ACTIVE_LAT,
  lon: ACTIVE_LON + (index - 2) * 0.045,
  span: 0.07 + (index % 2) * 0.025,
  height: 0.028 + index * 0.008,
  shear: (index - 2) * 0.02,
  width: 0.012,
  tilt: 0.4,
}));

function loopGeometry(radius: number, loop: SolarLoop) {
  const alongN = 32;
  const sides = 7;
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const bin = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const curr = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const axisA = new THREE.Vector3();
  const axisB = new THREE.Vector3();
  const positions = new Float32Array((alongN + 1) * sides * 3);
  const uvs = new Float32Array((alongN + 1) * sides * 2);
  const indices: number[] = [];
  const centerAt = (t: number, target: THREE.Vector3) => {
    const along = (t - 0.5) * loop.span;
    const lift = Math.sin(Math.PI * t) ** 1.08 * loop.height;
    dirOf(loop.lat + (t - 0.5) * loop.shear * 0.12, loop.lon + along, dir);
    target.copy(dir).multiplyScalar(radius * (1.006 + lift));
  };
  for (let i = 0; i <= alongN; i += 1) {
    const t = i / alongN;
    centerAt(t, curr);
    centerAt(Math.max(0, t - 0.03), prev);
    tangent.copy(curr).sub(prev);
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
    tangent.normalize();
    sideOf(tangent, side);
    bin.crossVectors(tangent, side).normalize();
    const tilt = Math.cos(loop.tilt);
    const spin = Math.sin(loop.tilt);
    axisA.copy(side).multiplyScalar(tilt).addScaledVector(bin, spin);
    axisB.copy(bin).multiplyScalar(tilt).addScaledVector(side, -spin);
    const tube = radius * loop.width * (0.55 + 0.45 * Math.sin(Math.PI * t));
    for (let k = 0; k < sides; k += 1) {
      const angle = (k / sides) * Math.PI * 2;
      const x = Math.cos(angle) * tube;
      const y = Math.sin(angle) * tube * 0.55;
      const vertex = i * sides + k;
      positions[vertex * 3] = curr.x + axisA.x * x + axisB.x * y;
      positions[vertex * 3 + 1] = curr.y + axisA.y * x + axisB.y * y;
      positions[vertex * 3 + 2] = curr.z + axisA.z * x + axisB.z * y;
      uvs[vertex * 2] = t;
      uvs[vertex * 2 + 1] = k / sides;
    }
  }
  for (let i = 0; i < alongN; i += 1) {
    for (let k = 0; k < sides; k += 1) {
      const a = i * sides + k;
      const b = i * sides + ((k + 1) % sides);
      const c = a + sides;
      const d = b + sides;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

const CORONA_VERT = `
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vLocal = position;
    vec3 camWorld = cameraPosition - modelMatrix[3].xyz;
    vCamLocal = vec3(
      dot(camWorld, modelMatrix[0].xyz),
      dot(camWorld, modelMatrix[1].xyz),
      dot(camWorld, modelMatrix[2].xyz)
    );
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const CORONA_FRAG = `
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  uniform float uRadius;
  uniform float uTime;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 ro = vCamLocal;
    vec3 rd = normalize(vLocal - ro);
    float travel = -dot(ro, rd);
    if (travel < 0.0) discard;
    vec3 impact = ro + rd * travel;
    float rho = length(impact);
    float h = rho / uRadius - 1.0;
    if (h < 0.002 || h > 0.1) discard;
    vec3 dir = impact / max(rho, 0.0001);
    float lat = abs(dir.y);
    float lon = atan(dir.z, dir.x);
    float eq = exp(-lat * lat * 5.5);
    float polar = smoothstep(0.48, 0.92, lat);
    float hole = smoothstep(0.22, 0.7, lat);
    float n1 = vnoise(vec2(lon * 1.4 + uTime * 0.006, lat * 2.4));
    float n2 = vnoise(vec2(lon * 4.5 - uTime * 0.01, h * 6.0));
    float blades = pow(0.5 + 0.5 * cos(lon * 2.0 + n1 * 1.3), 3.2);
    float scaleH = mix(0.07, 0.025, smoothstep(0.0, 0.75, lat));
    float stream = exp(-h / scaleH) * blades * eq;
    float plume = pow(0.5 + 0.5 * sin(lon * 13.0 + n2 * 2.4), 18.0) * polar * exp(-h / 0.03);
    float inner = exp(-pow(h / 0.012, 2.0));
    float diffuse = exp(-h / 0.045) * 0.04 * (1.0 - hole);
    float chrom = exp(-pow(h / 0.003, 2.0));
    vec3 color = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.94, 0.86), exp(-h * 40.0));
    color = mix(color, vec3(0.9, 0.16, 0.07), clamp(chrom, 0.0, 0.55));
    float alpha = clamp(inner * 0.16 + diffuse + stream * 0.28 + plume * 0.16 + chrom * 0.18, 0.0, 0.45);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

const LOOP_VERT = `
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    vLocal = position;
    vec3 camWorld = cameraPosition - modelMatrix[3].xyz;
    vCamLocal = vec3(
      dot(camWorld, modelMatrix[0].xyz),
      dot(camWorld, modelMatrix[1].xyz),
      dot(camWorld, modelMatrix[2].xyz)
    );
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const LOOP_FRAG = `
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  uniform float uTime;
  uniform float uGain;
  uniform float uRadius;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec3 ro = vCamLocal;
    vec3 rd = normalize(vLocal - ro);
    float travel = -dot(ro, rd);
    float rho = length(ro + rd * max(travel, 0.0));
    float clear = smoothstep(uRadius * 0.995, uRadius * 1.035, rho);
    vec3 n = normalize(vLocal);
    float front = smoothstep(-0.15, 0.2, dot(n, normalize(vCamLocal)));
    float foot = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
    float strand = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(vUv.y * 31.4 + vUv.x * 4.0), 1.4);
    float core = exp(-pow((fract(vUv.y * 3.0) - 0.5) * 2.2, 2.0));
    float flow = 0.7 + 0.3 * sin(vUv.x * 14.0 - uTime * 0.4 + vUv.y * 6.0);
    float arch = pow(sin(3.14159 * clamp(vUv.x, 0.0, 1.0)), 0.55);
    vec3 color = mix(vec3(0.42, 0.03, 0.025), vec3(1.0, 0.2, 0.1), core);
    color = mix(color, vec3(1.0, 0.5, 0.32), core * core * 0.45);
    float alpha = strand * foot * flow * arch * clear * front * uGain;
    if (alpha < 0.035) discard;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.95));
  }
`;

const FLARE_VERT = `
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vLocal = position;
    vec3 camWorld = cameraPosition - modelMatrix[3].xyz;
    vCamLocal = vec3(
      dot(camWorld, modelMatrix[0].xyz),
      dot(camWorld, modelMatrix[1].xyz),
      dot(camWorld, modelMatrix[2].xyz)
    );
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const FLARE_FRAG = `
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  uniform float uAmp;
  uniform float uSep;
  uniform float uLat;
  uniform float uLon;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    if (uAmp < 0.01) discard;
    vec3 n = normalize(vLocal);
    vec3 view = normalize(vCamLocal);
    if (dot(n, view) < 0.05) discard;
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.z, n.x);
    float dLon = atan(sin(lon - uLon), cos(lon - uLon));
    float across = lat - uLat;
    float curve = dLon * 0.22;
    float band = 0.012;
    float rib = exp(-pow((across - uSep - curve) / band, 2.0));
    rib += exp(-pow((across + uSep + curve) / band, 2.0));
    float along = exp(-pow(dLon / 0.075, 2.0));
    float kern = exp(-pow((across - uSep) / 0.007, 2.0) - pow((dLon - 0.012) / 0.016, 2.0));
    kern += exp(-pow((across + uSep) / 0.007, 2.0) - pow((dLon + 0.016) / 0.014, 2.0));
    float spot = (rib * 0.42 + kern * 1.35) * along * uAmp;
    if (spot < 0.04) discard;
    vec3 color = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.98, 0.94), clamp(kern * 1.6, 0.0, 1.0));
    gl_FragColor = vec4(color, clamp(spot, 0.0, 0.9));
  }
`;

function shellMaterial(radius: number, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    side: THREE.FrontSide,
    toneMapped: false,
    uniforms,
    vertexShader: fragmentShader === CORONA_FRAG ? CORONA_VERT : FLARE_VERT,
    fragmentShader,
  });
  material.uniforms.uRadius = { value: radius };
  return material;
}

const FILAMENTS = [
  { lat: 0.16, lon: 1.75, span: 0.52, shear: 0.65 },
  { lat: -0.3, lon: 3.95, span: 0.4, shear: -0.5 },
  { lat: 0.52, lon: 5.75, span: 0.34, shear: 0.38 },
];

function buildFilaments(radius: number) {
  const strands = 4;
  const per = 22;
  const cloud = makePoints(FILAMENTS.length * strands * per);
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const point = new THREE.Vector3();
  let cursor = 0;
  FILAMENTS.forEach((loop) => {
    for (let strand = 0; strand < strands; strand += 1) {
      const bias = (strand - (strands - 1) / 2) * 0.012;
      for (let i = 0; i < per; i += 1) {
        const t = i / (per - 1);
        const along = (t - 0.5) * loop.span;
        dirOf(loop.lat + along * loop.shear + bias, loop.lon + along, dir);
        sideOf(dir, side);
        point.copy(dir).multiplyScalar(radius * 1.008);
        point.addScaledVector(side, radius * gauss() * 0.004);
        putPoint(cloud, cursor, point, [0.1, 0.025, 0.03], 0.78 * (0.65 + 0.35 * Math.sin(Math.PI * t)), 1.7);
        cursor += 1;
      }
    }
  });
  return cloud;
}

function AnchoredSun({ radius }: { radius: number }) {
  const quiet = useMemo(() => QUIET_LOOPS.map((loop) => loopGeometry(radius, loop)), [radius]);
  const arcade = useMemo(() => ARCADE_LOOPS.map((loop) => loopGeometry(radius, loop)), [radius]);
  const filaments = useMemo(() => buildFilaments(radius), [radius]);
  const coronaMat = useMemo(
    () =>
      shellMaterial(radius, CORONA_FRAG, {
        uRadius: { value: radius },
        uTime: { value: 0 },
      }),
    [radius],
  );
  const promMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uGain: { value: 1 }, uRadius: { value: radius } },
        vertexShader: LOOP_VERT,
        fragmentShader: LOOP_FRAG,
      }),
    [],
  );
  const arcadeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uGain: { value: 0 }, uRadius: { value: radius } },
        vertexShader: LOOP_VERT,
        fragmentShader: LOOP_FRAG,
      }),
    [],
  );
  const flareMat = useMemo(
    () =>
      shellMaterial(radius, FLARE_FRAG, {
        uRadius: { value: radius },
        uAmp: { value: 0 },
        uSep: { value: 0.01 },
        uLat: { value: ACTIVE_LAT },
        uLon: { value: ACTIVE_LON },
      }),
    [radius],
  );
  const filMat = useMemo(() => pointMaterial(radius, THREE.NormalBlending, false), [radius]);
  useEffect(
    () => () => {
      quiet.forEach((geometry) => geometry.dispose());
      arcade.forEach((geometry) => geometry.dispose());
      filaments.geometry.dispose();
      coronaMat.dispose();
      promMat.dispose();
      arcadeMat.dispose();
      flareMat.dispose();
      filMat.dispose();
    },
    [quiet, arcade, filaments, coronaMat, promMat, arcadeMat, flareMat, filMat],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const phase = (t % 22.0) / 22.0;
    coronaMat.uniforms.uTime.value = t;
    promMat.uniforms.uTime.value = t;
    arcadeMat.uniforms.uTime.value = t;
    let flare = 0.0;
    if (phase > 0.42 && phase < 0.72) {
      const u = (phase - 0.42) / 0.3;
      flare = (1.0 - Math.exp(-u * 14.0)) * Math.exp(-Math.max(0.0, u - 0.12) * 5.5);
    }
    flareMat.uniforms.uAmp.value = flare;
    flareMat.uniforms.uSep.value = 0.007 + Math.min(1.0, Math.max(0.0, (phase - 0.46) / 0.28)) * 0.03;
    arcadeMat.uniforms.uGain.value = phase > 0.5 && phase < 0.9 ? Math.sin(((phase - 0.5) / 0.4) * Math.PI) * 0.95 : 0;
  });

  const coronaSegments = lowPowerDevice ? 40 : 72;
  return (
    <group>
      <mesh renderOrder={2} frustumCulled={false}>
        <sphereGeometry args={[radius * 1.12, coronaSegments, Math.round(coronaSegments * 0.62)]} />
        <primitive object={coronaMat} attach="material" />
      </mesh>
      {quiet.map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={promMat} renderOrder={3} frustumCulled={false} />
      ))}
      <points geometry={filaments.geometry} material={filMat} renderOrder={3} frustumCulled={false} />
      <mesh renderOrder={4} frustumCulled={false}>
        <sphereGeometry args={[radius * 1.008, lowPowerDevice ? 36 : 64, lowPowerDevice ? 24 : 40]} />
        <primitive object={flareMat} attach="material" />
      </mesh>
      {arcade.map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={arcadeMat} renderOrder={4} frustumCulled={false} />
      ))}
    </group>
  );
}

function CoronalMassEjection({ radius }: { radius: number }) {
  const front = useMemo(() => makePoints(48 * 7), []);
  const core = useMemo(() => makePoints(4 * 20), []);
  const frontMat = useMemo(() => pointMaterial(radius, THREE.AdditiveBlending, true), [radius]);
  const coreMat = useMemo(() => pointMaterial(radius, THREE.AdditiveBlending, true), [radius]);
  const axis = useRef(new THREE.Vector3(1, 0, 0));
  const side = useRef(new THREE.Vector3(0, 0, 1));
  const bin = useRef(new THREE.Vector3(0, 1, 0));
  const nose = useRef(new THREE.Vector3());
  const armed = useRef(false);
  const scatter = useMemo(() => {
    const frontJitter = new Float32Array(front.count * 2);
    const coreJitter = new Float32Array(core.count);
    for (let i = 0; i < frontJitter.length; i += 1) frontJitter[i] = gauss();
    for (let i = 0; i < coreJitter.length; i += 1) coreJitter[i] = gauss();
    return { frontJitter, coreJitter };
  }, [front.count, core.count]);
  useEffect(
    () => () => {
      front.geometry.dispose();
      core.geometry.dispose();
      frontMat.dispose();
      coreMat.dispose();
    },
    [front, core, frontMat, coreMat],
  );

  useFrame(({ clock }) => {
    const phase = (clock.elapsedTime % SOLAR_PERIOD) / SOLAR_PERIOD;
    const active = phase >= 0.07 && phase <= 0.5;
    const progress = active ? (phase - 0.07) / 0.43 : 0;
    if (active && !armed.current) {
      armed.current = true;
      dirOf(ACTIVE_LAT, ACTIVE_LON, axis.current);
      axis.current.applyAxisAngle(_yAxis, getBody("sun").spin);
      sideOf(axis.current, side.current);
      bin.current.crossVectors(axis.current, side.current).normalize();
    }
    if (!active) armed.current = false;
    const lift = progress * 0.18;
    const half = 0.08 + progress * 0.12;
    const fade = active ? (1 - progress) ** 1.45 : 0;
    for (let s = 0; s < 48; s += 1) {
      const edge = s / 47 - 0.5;
      const arch = Math.cos(edge * Math.PI);
      const ang = edge * 2 * half;
      const dist = radius * (1.05 + lift * arch ** 1.2);
      for (let k = 0; k < 7; k += 1) {
        const index = s * 7 + k;
        const shell = (k - 3) * 0.012 + scatter.frontJitter[index * 2] * 0.02;
        const slip = scatter.frontJitter[index * 2 + 1] * radius * (0.01 + lift * 0.02);
        nose.current
          .copy(axis.current)
          .multiplyScalar(Math.cos(ang) * dist * (1 + shell))
          .addScaledVector(side.current, Math.sin(ang) * dist)
          .addScaledVector(bin.current, slip);
        const o = index * 3;
        front.positions[o] = nose.current.x;
        front.positions[o + 1] = nose.current.y;
        front.positions[o + 2] = nose.current.z;
        front.colors[o] = 1;
        front.colors[o + 1] = 0.97;
        front.colors[o + 2] = 0.92;
        front.alphas[index] = fade * 0.14 * (0.35 + 0.65 * arch);
        front.sizes[index] = 1.05;
      }
    }
    (front.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (front.geometry.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;

    for (let strand = 0; strand < 4; strand += 1) {
      for (let s = 0; s < 20; s += 1) {
        const travelT = s / 19;
        const edge = travelT - 0.5;
        const arch = Math.cos(edge * Math.PI);
        const ang = edge * 2 * half * 0.58;
        const dist = radius * (1.04 + lift * 0.55 * arch ** 1.1);
        const twist = edge * Math.PI * 4.5 + (strand * Math.PI) / 2;
        const thick = radius * (0.012 + lift * 0.04) * (0.45 + 0.55 * arch);
        const index = strand * 20 + s;
        nose.current
          .copy(axis.current)
          .multiplyScalar(Math.cos(ang) * dist)
          .addScaledVector(side.current, Math.sin(ang) * dist + Math.sin(twist) * thick * 0.55)
          .addScaledVector(bin.current, Math.cos(twist) * thick + scatter.coreJitter[index] * radius * 0.01);
        const o = index * 3;
        core.positions[o] = nose.current.x;
        core.positions[o + 1] = nose.current.y;
        core.positions[o + 2] = nose.current.z;
        core.colors[o] = 1;
        core.colors[o + 1] = 0.24;
        core.colors[o + 2] = 0.34;
        core.alphas[index] = fade * 0.28 * (0.4 + 0.6 * arch);
        core.sizes[index] = 1.2;
      }
    }
    (core.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (core.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    (core.geometry.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;
  });

  return (
    <group>
      <points geometry={front.geometry} material={frontMat} renderOrder={2} frustumCulled={false} />
      <points geometry={core.geometry} material={coreMat} renderOrder={3} frustumCulled={false} />
    </group>
  );
}

const NEO_SHAPE = new Set(["bennu", "ryugu", "eros", "didymos", "dimorphos", "apophis", "phaethon"]);

function NeoShape({
  id,
  radius,
  roughness,
  meshRef,
}: {
  id: string;
  radius: number;
  roughness: number;
  meshRef: RefObject<THREE.Mesh | null>;
}) {
  const buffer = useLoader(THREE.FileLoader, `/__cursor/assets/neo/${id}.bin?v=2`, (loader) => {
    loader.setResponseType("arraybuffer");
  }) as ArrayBuffer;
  const map = useLoader(THREE.TextureLoader, textureUrl(`/neo/${id}.jpg`));
  const geometry = useMemo(() => {
    const view = new DataView(buffer);
    const verts = view.getUint32(0, true);
    const inds = view.getUint32(4, true);
    const posBytes = verts * 12;
    const nrmBytes = verts * 12;
    const uvBytes = verts * 8;
    const base = 8;
    const positions = new Float32Array(buffer.slice(base, base + posBytes));
    const normals = new Float32Array(buffer.slice(base + posBytes, base + posBytes + nrmBytes));
    const uvs = new Float32Array(buffer.slice(base + posBytes + nrmBytes, base + posBytes + nrmBytes + uvBytes));
    const indexAt = base + posBytes + nrmBytes + uvBytes;
    const indices = new Uint32Array(buffer.slice(indexAt, indexAt + inds * 4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    return geo;
  }, [buffer]);
  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = lowPowerDevice ? 2 : 8;
    map.generateMipmaps = !lowPowerDevice;
    map.minFilter = lowPowerDevice ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    map.needsUpdate = true;
  }, [map]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh ref={meshRef} geometry={geometry} scale={radius}>
      <meshStandardMaterial map={map} color="#ffffff" roughness={roughness} metalness={0.02} />
    </mesh>
  );
}

function PlanetSurface({
  def,
  textures,
  clip,
}: {
  def: BodyDef;
  textures: PlanetTextures;
  clip?: THREE.Plane;
}) {
  const map = (textures as Partial<Record<string, THREE.Texture>>)[def.id];
  if (def.kind === "恒星") {
    if (isCentauriStar(def.id) && map) {
      return <CentauriStarSurface map={map} id={def.id} clip={clip} />;
    }
    return (
      <meshBasicMaterial
        map={map}
        color={map ? "#ffffff" : def.swatch}
        clippingPlanes={clip ? [clip] : undefined}
        side={clip ? THREE.DoubleSide : THREE.FrontSide}
      />
    );
  }
  if (isSiriusBody(def.id) && map) {
    return <SiriusSurface map={map} variant={def.id === "sirius-a" ? "a" : "b"} clip={clip} />;
  }
  if (def.id === "earth") {
    return <EarthSurface day={textures.earth} night={textures.earthNight} rough={textures.earthRough} clip={clip} />;
  }
  const bumpKey = {
    mercury: "bumpMercury",
    venus: "bumpVenus",
    moon: "bumpMoon",
    mars: "bumpMars",
    ceres: "bumpCeres",
    vesta: "bumpVesta",
    pallas: "bumpPallas",
    hygiea: "bumpHygiea",
    juno: "bumpJuno",
    psyche: "bumpPsyche",
    pluto: "bumpPluto",
    charon: "bumpCharon",
    haumea: "bumpHaumea",
    makemake: "bumpMakemake",
    eris: "bumpEris",
    sedna: "bumpSedna",
    jupiter: "bumpJupiter",
    saturn: "bumpSaturn",
    uranus: "bumpUranus",
    neptune: "bumpNeptune",
    "proxima-b": "bumpProximaB",
    "proxima-c": "bumpProximaC",
    "proxima-d": "bumpProximaD",
  }[def.id] as keyof PlanetTextures | undefined;
  const roughKey = {
    ceres: "roughCeres",
    vesta: "roughVesta",
    pallas: "roughPallas",
    hygiea: "roughHygiea",
    juno: "roughJuno",
    psyche: "roughPsyche",
    pluto: "roughPluto",
    charon: "roughCharon",
    haumea: "roughHaumea",
    makemake: "roughMakemake",
    eris: "roughEris",
    sedna: "roughSedna",
    "proxima-b": "roughProximaB",
    "proxima-c": "roughProximaC",
    "proxima-d": "roughProximaD",
  }[def.id] as keyof PlanetTextures | undefined;
  if (def.id === "saturn" && map) {
    return <SaturnSurface map={map} bump={textures.bumpSaturn} clip={clip} />;
  }
  const bumpScale = {
    mercury: 0.058,
    venus: 0.014,
    moon: 0.036,
    mars: 0.046,
    ceres: 0.01,
    vesta: 0.006,
    pallas: 0.0055,
    hygiea: 0.004,
    juno: 0.0032,
    psyche: 0.0026,
    pluto: 0.008,
    charon: 0.006,
    haumea: 0.003,
    makemake: 0.005,
    eris: 0.0015,
    sedna: 0.004,
    jupiter: 0.032,
    saturn: 0.028,
    uranus: 0.016,
    neptune: 0.018,
    "proxima-b": 0.028,
    "proxima-c": 0.018,
    "proxima-d": 0.024,
  }[def.id];
  const icy = def.id === "pluto" || def.id === "charon" || def.id === "haumea" || def.id === "makemake" || def.id === "eris" || def.id === "sedna" || def.id === "proxima-c";
  const detailed = roughKey !== undefined;
  return (
    <meshStandardMaterial
      map={map}
      color={map ? (def.id === "proxima-b" ? "#d9cfc4" : "#ffffff") : def.swatch}
      bumpMap={bumpKey ? (textures[bumpKey] as THREE.Texture) : undefined}
      bumpScale={bumpScale ?? 0}
      roughnessMap={roughKey ? (textures[roughKey] as THREE.Texture) : undefined}
      metalnessMap={def.id === "psyche" ? textures.metalPsyche : undefined}
      roughness={detailed ? 1 : def.roughness}
      metalness={def.id === "psyche" ? 1 : icy ? 0 : detailed ? 0.04 : 0.03}
      clippingPlanes={clip ? [clip] : undefined}
      side={clip ? THREE.DoubleSide : THREE.FrontSide}
    />
  );
}

const ATMOSPHERE: Record<string, { color: string; power: number; strength: number; scale: number }> = {
  venus: { color: "#f0d7a4", power: 2.1, strength: 0.62, scale: 1.085 },
  earth: { color: "#7eb0ff", power: 3.2, strength: 0.48, scale: 1.032 },
  mars: { color: "#e7b59a", power: 3.6, strength: 0.22, scale: 1.018 },
  jupiter: { color: "#f0d8bc", power: 3.3, strength: 0.26, scale: 1.022 },
  saturn: { color: "#f3e2c4", power: 3.3, strength: 0.24, scale: 1.022 },
  uranus: { color: "#c8fff2", power: 2.7, strength: 0.4, scale: 1.038 },
  neptune: { color: "#6d92e6", power: 2.7, strength: 0.46, scale: 1.038 },
  "proxima-b": { color: "#d7b49a", power: 2.7, strength: 0.38, scale: 1.045 },
  "proxima-c": { color: "#9eb4cc", power: 2.5, strength: 0.48, scale: 1.06 },
  "proxima-d": { color: "#c4b4a4", power: 3.4, strength: 0.16, scale: 1.03 },
};

function Atmosphere({ def }: { def: BodyDef }) {
  const air = ATMOSPHERE[def.id];
  const material = useMemo(() => {
    if (!air) return null;
    return new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(air.color) },
        power: { value: air.power },
        strength: { value: air.strength },
        uLight: { value: new THREE.Vector3() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vNormalW;
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormalW = mat3(modelMatrix) * normal;
          gl_Position = projectionMatrix * viewMatrix * world;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 glowColor;
        uniform float power;
        uniform float strength;
        uniform vec3 uLight;
        varying vec3 vNormalW;
        varying vec3 vWorld;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(clamp(1.0 - dot(normalize(vNormalW), viewDir), 0.0, 1.0), power);
          float sunLit = max(dot(normalize(vNormalW), normalize(uLight - vWorld)), 0.0);
          float limb = fres * strength * (0.42 + 0.78 * sunLit);
          gl_FragColor = vec4(glowColor, limb);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [air]);

  useFrame(() => {
    if (!material) return;
    const host = getBody(def.host ?? "sun").position;
    material.uniforms.uLight.value.set(host.x - renderOrigin.x, host.y - renderOrigin.y, host.z - renderOrigin.z);
  }, 60);

  useEffect(() => () => material?.dispose(), [material]);
  if (!air || !material) return null;

  return (
    <mesh raycast={() => null}>
      <sphereGeometry args={[def.radius * air.scale, lowPowerDevice ? 48 : 64, lowPowerDevice ? 32 : 48]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

function SaturnSurface({ map, bump, clip }: { map: THREE.Texture; bump: THREE.Texture; clip?: THREE.Plane }) {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uBump: { value: bump },
        uLight: { value: new THREE.Vector3() },
      },
      clipping: Boolean(clip),
      clippingPlanes: clip ? [clip] : [],
      side: clip ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        #include <clipping_planes_pars_vertex>
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <clipping_planes_vertex>
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        #include <clipping_planes_pars_fragment>
        uniform sampler2D uMap;
        uniform sampler2D uBump;
        uniform vec3 uLight;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          #include <logdepthbuf_fragment>
          #include <clipping_planes_fragment>
          vec3 albedo = texture2D(uMap, vUv).rgb;
          albedo = clamp((albedo - vec3(0.62)) * 1.1 + vec3(0.62), 0.0, 1.0);
          float bump = texture2D(uBump, vUv).r - 0.5;
          vec3 N = normalize(vNormalW + vec3(bump * 0.06));
          vec3 L = normalize(uLight - vWorld);
          vec3 V = normalize(cameraPosition - vWorld);
          float ndl = max(dot(N, L), 0.0);
          float wrap = ndl * 0.86 + 0.1;
          float limb = mix(0.84, 1.0, pow(max(dot(N, V), 0.0), 0.4));
          vec3 lightColor = vec3(1.0, 0.953, 0.886);
          vec3 ambient = vec3(0.06, 0.055, 0.048);
          vec3 lit = albedo * (ambient + lightColor * wrap * 0.92) * limb;
          gl_FragColor = vec4(lit, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [map, bump, clip]);
  useFrame(() => {
    material.uniforms.uLight.value.set(-renderOrigin.x, -renderOrigin.y, -renderOrigin.z);
  }, 60);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" />;
}

function SaturnRings({ texture, radius }: { texture: THREE.Texture; radius: number }) {
  const geometry = useMemo(() => makeSaturnRingGeometry(radius * 1.22, radius * 2.18), [radius]);
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uLight: { value: new THREE.Vector3() },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uMap;
        uniform vec3 uLight;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          #include <logdepthbuf_fragment>
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.04) discard;
          vec3 N = normalize(vNormalW);
          if (!gl_FrontFacing) N = -N;
          vec3 L = normalize(uLight - vWorld);
          vec3 V = normalize(cameraPosition - vWorld);
          float ndl = dot(N, L);
          float front = max(ndl, 0.0);
          float back = max(-ndl, 0.0);
          float towardSun = pow(max(dot(-V, L), 0.0), 1.35);
          float scatter = towardSun * (0.35 + 0.65 * back);
          vec3 albedo = tex.rgb;
          vec3 lightColor = vec3(1.0, 0.953, 0.886) * 12.0;
          float energy = front * 1.02 + back * 0.7 + scatter * 0.56;
          vec3 ambient = vec3(0.08, 0.082, 0.09);
          vec3 lit = albedo * (ambient + lightColor * energy / 3.14159265);
          gl_FragColor = vec4(lit, tex.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [texture]);
  useFrame(() => {
    material.uniforms.uLight.value.set(-renderOrigin.x, -renderOrigin.y, -renderOrigin.z);
  }, 60);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh rotation={[Math.PI / 2, 0, 0]} geometry={geometry} material={material} />;
}
function LayerMaterial({ layer, clip }: { layer: InteriorLayer; clip?: THREE.Plane }) {
  const map = getMatterTextures()[layer.kind];
  const tinted = tintedMatter(layer.kind);
  const hot = hotMatter(layer.kind);
  const metal = layer.kind === "iron" || layer.kind === "metal";
  return (
    <meshStandardMaterial
      map={map}
      color={tinted ? layer.color : "#ffffff"}
      emissive={tinted ? layer.color : "#ffe1b8"}
      emissiveMap={map}
      emissiveIntensity={hot ? 0.48 : 0.18}
      roughness={metal ? 0.42 : layer.kind === "melt" ? 0.46 : layer.kind === "ice" ? 0.22 : layer.kind === "gas" ? 0.94 : 0.88}
      metalness={layer.kind === "iron" ? 0.62 : layer.kind === "metal" ? 0.48 : layer.kind === "melt" ? 0.28 : 0.02}
      bumpMap={map}
      bumpScale={layer.kind === "gas" || layer.kind === "plasma" || layer.kind === "ember" ? 0.004 : 0.012}
      clippingPlanes={clip ? [clip] : undefined}
      side={THREE.DoubleSide}
    />
  );
}

function HaumeaRing({ radius }: { radius: number }) {
  const geometry = useMemo(() => new THREE.RingGeometry(radius * 2.78, radius * 3.12, 160), [radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} geometry={geometry} raycast={() => null}>
      <meshStandardMaterial color="#d5e6ee" roughness={0.42} metalness={0} side={THREE.DoubleSide} transparent opacity={0.86} depthWrite={false} />
    </mesh>
  );
}

function BodyOrientation({ def, children, overlay }: { def: BodyDef; children: ReactNode; overlay?: ReactNode }) {
  const scale = NEO_SHAPE.has(def.id) ? ([1, 1, 1] as const) : (def.stretch ?? [1, 1, 1]);
  const content = (
    <>
      <group scale={scale}>{children}</group>
      {overlay}
    </>
  );
  if (def.id === "pluto" || def.id === "charon") return <group quaternion={PLUTO_POLE}>{content}</group>;
  return <group rotation={[0, 0, def.axialTilt]}>{content}</group>;
}

function Cutaway({ def }: { def: BodyDef }) {
  const textures = useTextures();
  const camera = useThree((s) => s.camera);
  const layers = INTERIORS[def.id];
  const planes = useMemo(() => layers.map(() => new THREE.Plane()), [layers]);
  const surface = useRef<THREE.Mesh>(null);
  const caps = useRef<(THREE.Mesh | null)[]>([]);
  const toCamera = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const cutNormal = useMemo(() => new THREE.Vector3(), []);
  const point = useMemo(() => new THREE.Vector3(), []);
  const face = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const zAxis = useMemo(() => new THREE.Vector3(0, 0, 1), []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const matter = getMatterTextures();
    matter.magma.offset.x += dt * 0.012;
    matter.melt.offset.y += dt * 0.016;
    matter.gas.offset.x += dt * 0.008;
    matter.plasma.offset.x += dt * 0.01;
    matter.ember.offset.y += dt * 0.006;
    matter.metal.offset.x += dt * 0.007;
    matter.core.offset.x += dt * 0.004;
    const rt = getBody(def.id);
    if (surface.current) surface.current.rotation.y = rt.spin;
    copyToRender(rt.position, point);
    toCamera.copy(camera.position).sub(point);
    if (toCamera.lengthSq() < 1e-8) return;
    toCamera.normalize();
    right.crossVectors(up, toCamera);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    cutNormal.copy(toCamera).negate().applyAxisAngle(right, 0.62);
    const shown = displayRadius(def.id, def.radius);
    const step = shown * 0.02;
    layers.forEach((_, index) => {
      const stick = index * step;
      point.copy(rt.position);
      copyToRender(rt.position, point);
      point.addScaledVector(cutNormal, -stick);
      planes[index].setFromNormalAndCoplanarPoint(cutNormal, point);
      const cap = caps.current[index];
      if (!cap) return;
      cap.position.copy(cutNormal).multiplyScalar(-(stick + shown * 0.014));
      face.copy(cutNormal).negate();
      cap.quaternion.setFromUnitVectors(zAxis, face);
    });
  }, 60);

  const segments = isSiriusBody(def.id) ? (lowPowerDevice ? 64 : 128) : def.radius > 0.35 ? 80 : 64;

  return (
    <>
      <BodyOrientation def={def} overlay={def.id === "haumea" ? <HaumeaRing radius={def.radius} /> : null}>
        {layers.map((layer, index) => (
          <mesh key={layer.name} ref={index === 0 ? surface : undefined}>
            <sphereGeometry args={[def.radius * layer.radius, segments, Math.round(segments * 0.72)]} />
            {index === 0 && def.id !== "halley" ? (
              <PlanetSurface def={def} textures={textures} clip={planes[index]} />
            ) : (
              <LayerMaterial layer={layer} clip={planes[index]} />
            )}
          </mesh>
        ))}
        {def.id === "saturn" ? <SaturnRings texture={textures.rings} radius={def.radius} /> : null}
      </BodyOrientation>
      {layers.map((layer, index) => (
        <mesh key={`${layer.name}-cap`} ref={(node) => { caps.current[index] = node; }} renderOrder={index + 1}>
          <circleGeometry args={[def.radius * layer.radius, 72]} />
          <LayerMaterial layer={layer} />
        </mesh>
      ))}
    </>
  );
}
const TAIL_VERT = `
  attribute float aAge;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uNear;
  uniform float uGain;
  varying vec3 vColor;
  varying float vAlpha;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vColor = aColor;
    vAlpha = pow(1.0 - aAge, 0.85) * uNear * uGain;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (46.0 / -mv.z), 1.0, 5.5);
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;

const TAIL_FRAG = `
  varying vec3 vColor;
  varying float vAlpha;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, vAlpha * pow(core, 1.65));
  }
`;

function makeTailPoints(count: number, blending: THREE.Blending, gain: number) {
  const positions = new Float32Array(count * 3);
  const ages = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aAge", new THREE.BufferAttribute(ages, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: { uNear: { value: 1 }, uGain: { value: gain } },
    vertexShader: TAIL_VERT,
    fragmentShader: TAIL_FRAG,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return { count, positions, ages, sizes, colors, geometry, material, points };
}

function CometTails({ def }: { def: BodyDef }) {
  const dust = useMemo(() => makeTailPoints(2100, THREE.NormalBlending, 0.62), []);
  const ion = useMemo(() => makeTailPoints(1100, THREE.AdditiveBlending, 0.74), []);
  const dustSeed = useMemo(() => {
    const beta = new Float32Array(dust.count);
    const across = new Float32Array(dust.count);
    const lift = new Float32Array(dust.count);
    const along = new Float32Array(dust.count);
    for (let i = 0; i < dust.count; i += 1) {
      const coma = i < 320;
      const unit = Math.max(1e-4, Math.random());
      dust.ages[i] = coma ? 0.04 : unit ** 2.1;
      dust.sizes[i] = coma ? 2.4 + Math.random() * 1.6 : 1.7 + Math.random() * 2.1;
      beta[i] = coma ? 0 : 0.05 + Math.random() ** 2.4 * 1.5;
      const g = Math.sqrt(-2 * Math.log(unit)) * Math.cos(Math.PI * 2 * Math.random());
      across[i] = Math.max(-1.6, Math.min(1.6, g));
      lift[i] = Math.max(-1.6, Math.min(1.6, Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(Math.PI * 2 * Math.random())));
      along[i] = Math.random() * 2 - 1;
      const pale = coma ? 0.85 : beta[i] / 1.55;
      dust.colors[i * 3] = 0.9 + pale * 0.1;
      dust.colors[i * 3 + 1] = 0.64 + pale * 0.26;
      dust.colors[i * 3 + 2] = 0.34 + pale * 0.32;
    }
    dust.geometry.getAttribute("aAge").needsUpdate = true;
    dust.geometry.getAttribute("aSize").needsUpdate = true;
    dust.geometry.getAttribute("aColor").needsUpdate = true;
    return { beta, across, lift, along };
  }, [dust]);
  const ionSeed = useMemo(() => {
    const across = new Float32Array(ion.count);
    const lift = new Float32Array(ion.count);
    const stream = new Float32Array(ion.count);
    for (let i = 0; i < ion.count; i += 1) {
      const unit = Math.max(1e-4, Math.random());
      ion.ages[i] = unit ** 1.45;
      ion.sizes[i] = 1.35 + Math.random() * 1.5;
      const g = Math.sqrt(-2 * Math.log(unit)) * Math.cos(Math.PI * 2 * Math.random());
      across[i] = Math.max(-1.4, Math.min(1.4, g * 0.42));
      lift[i] = Math.max(-1.2, Math.min(1.2, Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(Math.PI * 2 * Math.random()) * 0.35));
      stream[i] = Math.random() < 0.82 ? i % 4 : 1.5 + (Math.random() - 0.5) * 2.2;
      const hot = Math.random();
      ion.colors[i * 3] = 0.62 + hot * 0.28;
      ion.colors[i * 3 + 1] = 0.84 + hot * 0.12;
      ion.colors[i * 3 + 2] = 1;
    }
    ion.geometry.getAttribute("aAge").needsUpdate = true;
    ion.geometry.getAttribute("aSize").needsUpdate = true;
    ion.geometry.getAttribute("aColor").needsUpdate = true;
    return { across, lift, stream };
  }, [ion]);
  const sample = useMemo(() => new THREE.Vector3(), []);
  const radial = useMemo(() => new THREE.Vector3(), []);
  const side = useMemo(() => new THREE.Vector3(), []);
  const lift = useMemo(() => new THREE.Vector3(), []);
  const tangent = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useEffect(
    () => () => {
      dust.geometry.dispose();
      dust.material.dispose();
      ion.geometry.dispose();
      ion.material.dispose();
    },
    [dust, ion],
  );

  useFrame(({ clock }) => {
    const rt = getBody(def.id);
    const dist = Math.max(rt.position.length(), 0.001);
    const near = 1 - THREE.MathUtils.smoothstep(dist, 4.2, 14);
    dust.material.uniforms.uNear.value = near;
    ion.material.uniforms.uNear.value = near;
    dust.points.visible = near > 0.03;
    ion.points.visible = near > 0.03;
    if (near <= 0.03) return;
    let mean = rt.angle % (Math.PI * 2);
    if (mean < 0) mean += Math.PI * 2;
    if (mean > Math.PI) mean -= Math.PI * 2;
    radial.copy(rt.position).multiplyScalar(1 / dist);
    side.crossVectors(radial, up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    lift.crossVectors(side, radial).normalize();
    const span = 0.006 + near * 0.02;
    for (let i = 0; i < dust.count; i += 1) {
      const o = i * 3;
      if (i < 320) {
        const shell = 0.02 + Math.abs(dustSeed.across[i]) * 0.07;
        dust.positions[o] = dustSeed.across[i] * shell;
        dust.positions[o + 1] = dustSeed.lift[i] * shell * 0.65;
        dust.positions[o + 2] = dustSeed.along[i] * shell;
        continue;
      }
      const age = dust.ages[i];
      writeOrbitPosition(def, mean - span * age ** 1.15, sample, "mean", false);
      const release = Math.max(sample.length(), 0.001);
      tangent.copy(sample).multiplyScalar(1 / release);
      sample.addScaledVector(tangent, age ** 1.12 * dustSeed.beta[i] * (0.3 + near * 1.45));
      const spread = (0.006 + age * (0.16 + dustSeed.beta[i] * 0.22)) * (0.4 + near);
      const thick = (0.004 + age * 0.07) * (0.4 + near);
      sample.addScaledVector(side, dustSeed.across[i] * spread);
      sample.addScaledVector(lift, dustSeed.lift[i] * thick);
      sample.addScaledVector(radial, dustSeed.along[i] * age * 0.12);
      dust.positions[o] = sample.x - rt.position.x;
      dust.positions[o + 1] = sample.y - rt.position.y;
      dust.positions[o + 2] = sample.z - rt.position.z;
    }
    const ionLen = 0.35 + near * 7.4;
    const time = clock.elapsedTime;
    for (let i = 0; i < ion.count; i += 1) {
      const age = ion.ages[i];
      const len = ionLen * age ** 0.9;
      const wave = Math.sin(age * 26 + ionSeed.stream[i] * 2.1 + time * 0.7) * (0.004 + age * 0.016);
      const spread = (0.002 + age * 0.02) * (0.5 + near);
      const filament = (ionSeed.stream[i] - 1.5) * 0.012 * age;
      const o = i * 3;
      const across = filament + ionSeed.across[i] * spread + wave;
      const raised = ionSeed.lift[i] * spread * 0.65;
      ion.positions[o] = radial.x * len + side.x * across + lift.x * raised;
      ion.positions[o + 1] = radial.y * len + side.y * across + lift.y * raised;
      ion.positions[o + 2] = radial.z * len + side.z * across + lift.z * raised;
    }
    (dust.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (ion.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  });

  return (
    <>
      <primitive object={dust.points} />
      <primitive object={ion.points} />
    </>
  );
}

function CometVisual({ def }: { def: BodyDef }) {
  const coma = useRef<THREE.Mesh>(null);
  const nucleus = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const rt = getBody(def.id);
    if (nucleus.current) nucleus.current.rotation.y = rt.spin;
    const dist = Math.max(rt.position.length(), 0.001);
    const near = 1 - THREE.MathUtils.smoothstep(dist, 4.4, 15);
    if (coma.current) {
      coma.current.scale.setScalar((0.16 + near * 0.3) / 0.2);
      (coma.current.material as THREE.MeshBasicMaterial).opacity = 0.02 + near * 0.07;
    }
  });

  return (
    <group>
      <mesh ref={nucleus}>
        <sphereGeometry args={[def.radius, 24, 16]} />
        <meshStandardMaterial color="#1a1714" roughness={1} metalness={0} />
      </mesh>
      <mesh ref={coma}>
        <sphereGeometry args={[0.2, 24, 16]} />
        <meshBasicMaterial color="#e7eef6" transparent opacity={0.12} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <CometTails def={def} />
    </group>
  );
}

function BodyView({ def }: { def: BodyDef }) {
  const textures = useTextures();
  const root = useRef<THREE.Group>(null);
  const surface = useRef<THREE.Mesh>(null);
  const clouds = useRef<THREE.Mesh>(null);
  const gl = useThree((s) => s.gl);
  const selected = useSolar((s) => s.selectedId === def.id);
  const showInterior = useSolar((s) => s.showInterior);
  const cutaway = selected && showInterior;
  const shown = displayRadius(def.id, def.radius);
  const visualScale = shown / def.radius;
  const centauri = isCentauriStar(def.id) || isProximaSystem(def.id);
  const primary =
    def.kind === "恒星" ||
    def.kind === "主序星" ||
    def.kind === "白矮星" ||
    def.radius > 0.28 ||
    def.id === "moon" ||
    def.id === "mercury" ||
    def.id === "mars";
  const segments = isSiriusBody(def.id)
    ? lowPowerDevice
      ? 64
      : 160
    : lowPowerDevice
      ? centauri
        ? 48
        : 32
      : centauri
        ? 128
        : primary
          ? 96
          : def.radius < 0.08
            ? 128
            : 64;
  const rings = lowPowerDevice
    ? Math.round(segments * 0.72)
    : isSiriusBody(def.id) || centauri || primary
      ? Math.max(64, Math.round(segments * 0.72))
      : Math.round(segments * 0.72);

  useLayoutEffect(() => {
    if (root.current) markFloatWorld(root.current);
  }, []);

  useFrame(() => {
    const rt = getBody(def.id);
    root.current?.position.copy(rt.position);
    if (surface.current) surface.current.rotation.y = def.id === "charon" ? -rt.angle : rt.spin;
    if (clouds.current) clouds.current.rotation.y = -rt.spin * 0.42;
  });

  const select = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    useSolar.getState().select(def.id);
  };

  const analytic = isAnalyticBody(def.id);
  const visual = (
      <group ref={root}>
      <group scale={visualScale}>
      {cutaway ? (
        <Cutaway def={def} />
      ) : def.id === "halley" ? (
        <CometVisual def={def} />
      ) : (
      <BodyOrientation def={def} overlay={def.id === "haumea" ? <HaumeaRing radius={def.radius} /> : null}>
        {NEO_SHAPE.has(def.id) ? (
          <Suspense fallback={null}>
            <NeoShape id={def.id} radius={def.radius} roughness={def.roughness} meshRef={surface} />
          </Suspense>
        ) : (
        <mesh ref={surface}>
          <sphereGeometry args={[def.radius, segments, rings]} />
          <PlanetSurface def={def} textures={textures} />
          {def.id === "sun" ? <AnchoredSun radius={def.radius} /> : null}
          {def.kind === "恒星" && def.id !== "sun" ? (
            <StarGlow radius={shown} color={def.swatch} extent={def.id === "proxima" ? 0.28 : 0.18} flare={def.id === "proxima"} />
          ) : null}
          {def.id === "sirius-a" ? <SiriusGlow radius={def.radius} variant="a" /> : null}
          {def.id === "sirius-b" ? <SiriusGlow radius={def.radius} variant="b" /> : null}
        </mesh>
        )}
        {def.id === "earth" ? (
          <mesh ref={clouds}>
            <sphereGeometry args={[def.radius * 1.02, 64, 40]} />
            <meshStandardMaterial
              color="#ffffff"
              alphaMap={textures.clouds}
              transparent
              depthWrite={false}
              roughness={1}
              metalness={0}
            />
          </mesh>
        ) : null}
        {def.id === "saturn" ? <SaturnRings texture={textures.rings} radius={def.radius} /> : null}
        {def.id === "sun" ? <CoronalMassEjection radius={def.radius} /> : def.kind === "恒星" ? null : <Atmosphere def={def} />}
      </BodyOrientation>
      )}
      </group>
      <mesh
        onClick={select}
        onPointerOver={(event) => {
          event.stopPropagation();
          gl.domElement.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "";
        }}
      >
        <sphereGeometry args={[def.kind === "近地天体" ? Math.max(def.radius * 2.4, 0.02) : isProximaSystem(def.id) ? Math.max(shown * 2.1, 0.04) : Math.max(def.radius * 1.25, def.id === "sun" || def.id === "sirius-a" ? def.radius : def.id === "sirius-b" ? 0.55 : 0.36), 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      </group>
  );

  if (!analytic) {
    return (
      <StructureLayer>
        <Trail def={def} />
        {visual}
      </StructureLayer>
    );
  }

  return (
    <>
      <StructureLayer>
        <Trail def={def} />
      </StructureLayer>
      {visual}
    </>
  );
}

const BELT_AU = 6;
const BELT_ROCKS = lowPowerDevice ? 700 : 9600;
const BELT_DUST = lowPowerDevice ? 1600 : 42000;
const KIRKWOOD = [2.5, 2.82, 2.96, 3.27];

type BeltOrbit = {
  axis: number;
  angle: number;
  speed: number;
  inc: number;
  node: number;
  ecc: number;
  spin: number;
  au: number;
};

function sampleBeltOrbit(): BeltOrbit {
  let au = 2.7;
  for (let attempt = 0; attempt < 28; attempt += 1) {
    const trial = 2.12 + Math.random() * 1.22;
    const weight =
      0.2 +
      Math.exp(-((trial - 2.64) ** 2) / 0.16) +
      0.48 * Math.exp(-((trial - 3.14) ** 2) / 0.028);
    if (Math.random() > Math.min(1, weight)) continue;
    if (KIRKWOOD.some((gap) => Math.abs(trial - gap) < 0.038)) continue;
    au = trial;
    break;
  }
  return {
    au,
    axis: au * BELT_AU,
    angle: Math.random() * Math.PI * 2,
    speed: MARS_OMEGA * (1.52 / au) ** 1.5,
    inc: Math.min(Math.abs(gauss()) * 0.15, 0.58),
    node: Math.random() * Math.PI * 2,
    ecc: Math.min(Math.abs(gauss()) * 0.09, 0.3),
    spin: MARS_OMEGA * 686.98 * (24 / (3.2 + Math.random() * 14)),
  };
}

function beltClass(au: number) {
  const roll = Math.random();
  if (au < 2.5) {
    if (roll < 0.46) return "S";
    if (roll < 0.9) return "C";
    return "M";
  }
  if (au < 3) {
    if (roll < 0.16) return "S";
    if (roll < 0.9) return "C";
    return "M";
  }
  if (roll < 0.07) return "S";
  if (roll < 0.96) return "C";
  return "M";
}

function stoneTexture(kind: "C" | "S" | "M") {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Texture();
  ctx.fillStyle = kind === "C" ? "#2a2c28" : kind === "S" ? "#8a7360" : "#9aa3aa";
  ctx.fillRect(0, 0, 128, 128);
  const specks = kind === "C" ? 90 : 55;
  for (let i = 0; i < specks; i += 1) {
    if (kind === "C") ctx.fillStyle = `rgba(8, 8, 6, ${0.25 + Math.random() * 0.45})`;
    else if (kind === "S") ctx.fillStyle = Math.random() < 0.55 ? "#6a4632" : "#d2c3b0";
    else ctx.fillStyle = Math.random() < 0.5 ? "#5e686e" : "#e4eaee";
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * 128,
      Math.random() * 128,
      1 + Math.random() * (kind === "M" ? 4 : 7),
      0.6 + Math.random() * 2.4,
      Math.random() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = lowPowerDevice ? 2 : 8;
  return map;
}

function rockGeometry(seed: number) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position;
  let state = seed >>> 0;
  const rnd = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < position.count; i += 1) {
    const stretch = 0.62 + rnd() * 0.7;
    position.setXYZ(
      i,
      position.getX(i) * stretch,
      position.getY(i) * (0.58 + rnd() * 0.75),
      position.getZ(i) * (0.6 + rnd() * 0.7),
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

const BELT_VERT_PREFIX = `
attribute float aAxis;
attribute float aAngle;
attribute float aSpeed;
attribute float aInc;
attribute float aNode;
attribute float aEcc;
attribute float aSpin;
uniform float uTime;
`;

const BELT_ORBIT = `
float ang = aAngle + uTime * aSpeed;
float c = cos(ang);
float s = sin(ang);
float radial = aAxis * (1.0 - aEcc * aEcc) / max(0.25, 1.0 + aEcc * c);
float ci = cos(aInc);
float si = sin(aInc);
float cn = cos(aNode);
float sn = sin(aNode);
vec3 tilted = vec3(radial * c, radial * s * si, radial * s * ci);
vec3 orb = vec3(tilted.x * cn + tilted.z * sn, tilted.y, -tilted.x * sn + tilted.z * cn);
`;

function attachOrbit(geometry: THREE.BufferGeometry, orbits: BeltOrbit[], instanced: boolean) {
  const axis = new Float32Array(orbits.length);
  const angle = new Float32Array(orbits.length);
  const speed = new Float32Array(orbits.length);
  const inc = new Float32Array(orbits.length);
  const node = new Float32Array(orbits.length);
  const ecc = new Float32Array(orbits.length);
  const spin = new Float32Array(orbits.length);
  orbits.forEach((orbit, index) => {
    axis[index] = orbit.axis;
    angle[index] = orbit.angle;
    speed[index] = orbit.speed;
    inc[index] = orbit.inc;
    node[index] = orbit.node;
    ecc[index] = orbit.ecc;
    spin[index] = orbit.spin;
  });
  const Attribute = instanced ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  geometry.setAttribute("aAxis", new Attribute(axis, 1));
  geometry.setAttribute("aAngle", new Attribute(angle, 1));
  geometry.setAttribute("aSpeed", new Attribute(speed, 1));
  geometry.setAttribute("aInc", new Attribute(inc, 1));
  geometry.setAttribute("aNode", new Attribute(node, 1));
  geometry.setAttribute("aEcc", new Attribute(ecc, 1));
  geometry.setAttribute("aSpin", new Attribute(spin, 1));
}

function RockField({
  geometry,
  count,
  map,
  color,
  roughness,
  metalness,
  uniforms,
}: {
  geometry: THREE.BufferGeometry;
  count: number;
  map: THREE.Texture;
  color: string;
  roughness: number;
  metalness: number;
  uniforms: { uTime: { value: number } };
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const current = mesh.current;
    if (!current) return;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i += 1) {
      const power = Math.random();
      const size = Math.min(0.034, 0.0075 / Math.pow(Math.max(power, 0.04), 0.42));
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      dummy.scale.set(size * (0.7 + Math.random() * 0.6), size * (0.65 + Math.random() * 0.7), size * (0.7 + Math.random() * 0.55));
      dummy.updateMatrix();
      current.setMatrixAt(i, dummy.matrix);
      tint.set(color);
      tint.offsetHSL(0, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.08);
      current.setColorAt(i, tint);
    }
    current.instanceMatrix.needsUpdate = true;
    if (current.instanceColor) current.instanceColor.needsUpdate = true;
  }, [color, count]);

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial
        map={map}
        roughness={roughness}
        metalness={metalness}
        onBeforeCompile={(shader) => {
          shader.uniforms.uTime = uniforms.uTime;
          shader.uniforms.uOrigin = originUniform;
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>", `#include <common>\nuniform vec3 uOrigin;\n${BELT_VERT_PREFIX}`)
            .replace(
              "#include <project_vertex>",
              `
              float spin = uTime * aSpin;
              float cs = cos(spin);
              float ss = sin(spin);
              vec3 spun = vec3(cs * transformed.x + ss * transformed.z, transformed.y, -ss * transformed.x + cs * transformed.z);
              vec4 mvPosition = vec4(spun, 1.0);
              #ifdef USE_INSTANCING
                mvPosition = instanceMatrix * mvPosition;
              #endif
              ${BELT_ORBIT}
              mvPosition.xyz += orb - uOrigin;
              mvPosition = modelViewMatrix * mvPosition;
              gl_Position = projectionMatrix * mvPosition;
              `,
            );
        }}
      />
    </instancedMesh>
  );
}

function Asteroids() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const catalog = useMemo(() => {
    const groups: Record<"C" | "S" | "M", BeltOrbit[]> = { C: [], S: [], M: [] };
    for (let i = 0; i < BELT_ROCKS; i += 1) {
      const orbit = sampleBeltOrbit();
      const kind = beltClass(orbit.au);
      groups[kind].push(orbit);
    }
    const make = (kind: "C" | "S" | "M", seed: number) => {
      const geometry = rockGeometry(seed);
      attachOrbit(geometry, groups[kind], true);
      return { geometry, count: groups[kind].length };
    };
    const dustOrbits: BeltOrbit[] = [];
    for (let i = 0; i < BELT_DUST; i += 1) dustOrbits.push(sampleBeltOrbit());
    const dust = new THREE.BufferGeometry();
    dust.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BELT_DUST * 3), 3));
    attachOrbit(dust, dustOrbits, false);
    const dustMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: uniforms.uTime, uOrigin: originUniform },
      vertexShader: `
        ${BELT_VERT_PREFIX}
        uniform vec3 uOrigin;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          ${BELT_ORBIT}
          vec4 mv = viewMatrix * vec4(orb - uOrigin, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 1.35;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(0.62, 0.58, 0.5, 0.42 * (1.0 - smoothstep(0.1, 0.5, d)));
        }
      `,
    });
    return {
      C: make("C", 11),
      S: make("S", 29),
      M: make("M", 47),
      dust,
      dustMaterial,
      maps: {
        C: stoneTexture("C"),
        S: stoneTexture("S"),
        M: stoneTexture("M"),
      },
    };
  }, [uniforms]);

  useEffect(
    () => () => {
      catalog.C.geometry.dispose();
      catalog.S.geometry.dispose();
      catalog.M.geometry.dispose();
      catalog.dust.dispose();
      catalog.dustMaterial.dispose();
      catalog.maps.C.dispose();
      catalog.maps.S.dispose();
      catalog.maps.M.dispose();
    },
    [catalog],
  );

  useFrame((_, raw) => {
    const state = useSolar.getState();
    uniforms.uTime.value += state.paused ? 0 : Math.min(raw, 0.05) * state.speed;
  });

  return (
    <StructureLayer>
      <RockField geometry={catalog.C.geometry} count={catalog.C.count} map={catalog.maps.C} color="#3a3c36" roughness={0.98} metalness={0.02} uniforms={uniforms} />
      <RockField geometry={catalog.S.geometry} count={catalog.S.count} map={catalog.maps.S} color="#b08968" roughness={0.78} metalness={0.16} uniforms={uniforms} />
      <RockField geometry={catalog.M.geometry} count={catalog.M.count} map={catalog.maps.M} color="#c5ced4" roughness={0.34} metalness={0.84} uniforms={uniforms} />
      <points geometry={catalog.dust} material={catalog.dustMaterial} frustumCulled={false} />
    </StructureLayer>
  );
}

const PRIMARY_LABELS = new Set(["sun", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "alpha-cen-a", "alpha-cen-b", "proxima", "sirius-a", "sirius-b"]);
const LABEL_FONT = 15;
const LABEL_HEIGHT = 17;
const LABEL_OFFSETS: [number, number][] = [
  [0, 0],
  [0, -18],
  [0, -36],
  [22, -10],
  [-22, -10],
  [0, -54],
  [34, -28],
  [-34, -28],
  [0, 20],
  [46, 0],
  [-46, 0],
  [0, -72],
];

type LabelCandidate = {
  el: HTMLSpanElement;
  id: string;
  x: number;
  y: number;
  scale: number;
  lift: number;
  priority: number;
  width: number;
  height: number;
};

type LabelBox = { left: number; top: number; right: number; bottom: number };

function labelWidth(text: string) {
  let units = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    units += code > 255 ? 1 : code === 32 ? 0.4 : 0.64;
  }
  return units * LABEL_FONT + Math.max(0, text.length - 1) * 1.2 + 8;
}

function labelPriority(id: string, kind: string | undefined, selectedId: string | null) {
  if (id === selectedId) return 100;
  if (PRIMARY_LABELS.has(id)) return 80;
  if (id === "moon" || id === "charon") return 66;
  if (id === "belt" || id === "kuiper" || id === "oort" || id === "sirius") return 50;
  if (kind === "矮行星" || kind === "分离天体" || kind === "彗星") return 34;
  if (kind === "小行星" || kind === "近地天体") return 22;
  return 42;
}

function labelBox(item: LabelCandidate, ox: number, oy: number): LabelBox {
  const ax = item.x + ox;
  const ay = item.y + oy;
  const width = item.width * item.scale;
  const height = item.height * item.scale;
  const left = ax - width / 2;
  const top = ay - item.lift * item.height + (item.height / 2) * (1 - item.scale);
  return { left, top, right: left + width, bottom: top + height };
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad: number) {
  return a.left < b.right + pad && a.right + pad > b.left && a.top < b.bottom + pad && a.bottom + pad > b.top;
}

function readUiBoxes(): LabelBox[] {
  const boxes: LabelBox[] = [];
  for (const selector of [".topbar", ".dock", ".detail-float"]) {
    const node = document.querySelector(selector);
    if (!node) continue;
    const rect = node.getBoundingClientRect();
    boxes.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
  }
  return boxes;
}

function LabelProjector({ layer }: { layer: RefObject<HTMLDivElement | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const nodes = useRef<Map<string, HTMLSpanElement>>(new Map());
  const vec = useRef(new THREE.Vector3());
  const edge = useRef(new THREE.Vector3());
  const candidates = useRef<LabelCandidate[]>([]);

  useEffect(() => {
    const host = layer.current;
    return () => {
      host?.replaceChildren();
      nodes.current.clear();
    };
  }, [layer]);

  useFrame(() => {
    const host = layer.current;
    if (!host) return;
    const state = useSolar.getState();
    host.hidden = !state.showLabels;
    if (!state.showLabels) return;

    const ensure = (id: string, text: string) => {
      let el = nodes.current.get(id);
      if (!el) {
        el = document.createElement("span");
        el.className = "sky-label";
        el.textContent = text;
        host.appendChild(el);
        nodes.current.set(id, el);
      }
      return el;
    };

    const hide = (el: HTMLSpanElement) => {
      el.style.opacity = "0";
    };

    const list = candidates.current;
    list.length = 0;

    const offer = (
      id: string,
      text: string,
      kind: string | undefined,
      x: number,
      y: number,
      scale: number,
      lift: number,
      selected: boolean,
    ) => {
      const el = ensure(id, text);
      el.classList.toggle("is-selected", selected);
      if (x < -24 || y < -24 || x > size.width + 24 || y > size.height + 24) {
        hide(el);
        return;
      }
      list.push({
        el,
        id,
        x,
        y,
        scale,
        lift,
        priority: labelPriority(id, kind, state.selectedId),
        width: labelWidth(text),
        height: LABEL_HEIGHT,
      });
    };

    for (const def of BODIES) {
      const el = ensure(def.id, def.name);
      if (def.kind === "近地天体" && state.topic !== "watch" && state.selectedId !== def.id) {
        hide(el);
        continue;
      }
      const interstellar = def.id.startsWith("alpha-cen-") || def.id.startsWith("proxima");
      if (interstellar && state.selectedId !== def.id && camera.position.distanceTo(getBody(def.id).position) > 180000) {
        hide(el);
        continue;
      }
      const rt = getBody(def.id);
      const shown = displayRadius(def.id, def.radius);
      const lift = shown + (def.id === "saturn" ? 0.62 : def.id === "sun" ? 0.35 : Math.min(0.24, Math.max(shown * 0.85, 0.02)));
      vec.current.copy(rt.position);
      vec.current.y += lift;
      vec.current.project(camera);
      if (vec.current.z > 1) {
        hide(el);
        continue;
      }
      const x = (vec.current.x * 0.5 + 0.5) * size.width;
      const y = (-vec.current.y * 0.5 + 0.5) * size.height;
      const selected = state.selectedId === def.id;
      if (!selected && !PRIMARY_LABELS.has(def.id) && def.id !== "moon" && def.id !== "charon") {
        edge.current.copy(rt.position);
        edge.current.x += shown;
        edge.current.project(camera);
        const ex = (edge.current.x * 0.5 + 0.5) * size.width;
        const ey = (-edge.current.y * 0.5 + 0.5) * size.height;
        if (Math.hypot(ex - x, ey - y) < 3.2) {
          hide(el);
          continue;
        }
      }
      offer(def.id, def.name, def.kind, x, y, 1, 1.3, selected);
    }

    const earth = getBody("earth").position;
    const fleetOn = state.topic === "fleet" || camera.position.distanceTo(earth) < 8;
    for (const craft of CRAFTS) {
      const el = ensure(craft.id, craft.name);
      const showCraft = state.selectedId === craft.id || (fleetOn && (!craft.group || craft.id.endsWith("-1") || state.selectedId === craft.group));
      if (!showCraft) {
        hide(el);
        continue;
      }
      vec.current.copy(craftPosition(craft.id));
      vec.current.project(camera);
      if (vec.current.z > 1) {
        hide(el);
        continue;
      }
      const craftX = (vec.current.x * 0.5 + 0.5) * size.width;
      const craftY = (-vec.current.y * 0.5 + 0.5) * size.height;
      offer(craft.id, craft.name, undefined, craftX, craftY, 1, 1.4, state.selectedId === craft.id);
    }

    const placeAnchor = (id: string, text: string, at: THREE.Vector3, hidden: boolean) => {
      const el = ensure(id, text);
      if (hidden) {
        hide(el);
        return;
      }
      vec.current.copy(at);
      vec.current.project(camera);
      if (vec.current.z > 1) {
        hide(el);
        return;
      }
      const x = (vec.current.x * 0.5 + 0.5) * size.width;
      const y = (-vec.current.y * 0.5 + 0.5) * size.height;
      offer(id, text, undefined, x, y, 1, 1.3, state.selectedId === id);
    };

    vec.current.set(2.7 * 6, 1.1, 0);
    placeAnchor("belt", "小行星带", vec.current.clone(), false);
    const camR = camera.position.length();
    const siriusDist = camera.position.distanceTo(SIRIUS_BARYCENTER);
    placeAnchor("kuiper", "柯伊伯带", kuiperAnchor, camR > 9000 || camR < 40);
    placeAnchor("oort", "奥尔特云", oortAnchor, camR < 8000);
    placeAnchor("sirius", "天狼星系", SIRIUS_BARYCENTER, siriusDist > 2400);
    vec.current.set(ALPHA_CEN_ORIGIN[0], ALPHA_CEN_ORIGIN[1], ALPHA_CEN_ORIGIN[2]);
    placeAnchor(
      "alpha-cen",
      "半人马座 α",
      vec.current.clone(),
      camera.position.distanceTo(vec.current) < 2400 || camera.position.length() < 900000,
    );

    list.sort((a, b) => b.priority - a.priority || b.width - a.width);
    const occupied: LabelBox[] = [];
    const ui = readUiBoxes();
    const pad = 4;

    for (const item of list) {
      const selected = item.priority >= 100;
      const primary = item.priority >= 66;
      const attempts = selected || primary ? LABEL_OFFSETS.length : 4;
      let placedBox: LabelBox | null = null;
      let placedOffset: [number, number] = [0, 0];
      for (let i = 0; i < attempts; i += 1) {
        const offset = LABEL_OFFSETS[i];
        const box = labelBox(item, offset[0], offset[1]);
        const hitsLabel = occupied.some((other) => boxesOverlap(box, other, pad));
        const hitsUi = ui.some((other) => boxesOverlap(box, other, 2));
        const offscreen = box.right < 8 || box.left > size.width - 8 || box.bottom < 8 || box.top > size.height - 8;
        if (!hitsLabel && !hitsUi && !offscreen) {
          placedBox = box;
          placedOffset = offset;
          break;
        }
      }
      if (!placedBox && selected) {
        placedOffset = [0, 0];
        placedBox = labelBox(item, 0, 0);
      }
      if (!placedBox) {
        hide(item.el);
        continue;
      }
      occupied.push(placedBox);
      item.el.style.transform = `translate3d(${item.x + placedOffset[0]}px, ${item.y + placedOffset[1]}px, 0) translate(-50%, -${item.lift * 100}%) scale(${item.scale})`;
      item.el.style.opacity = "1";
    }
  });

  return null;
}

const neoOrbitPaths = BODIES.filter((body) => body.kind === "近地天体" && body.orbit > 0 && !body.parent).map((def) => {
  const segments = def.eccentricity ? (def.eccentricity > 0.7 ? 720 : 360) : 192;
  const points: THREE.Vector3[] = [];
  const sample = new THREE.Vector3();
  for (let i = 0; i <= segments; i += 1) {
    writeOrbitPosition(def, (i / segments) * Math.PI * 2, sample, "true");
    points.push(sample.clone());
  }
  return points;
});

function NeoOrbitPainter({ target }: { target: RefObject<HTMLCanvasElement | null> }) {
  const { camera, size } = useThree();
  const projected = useMemo(() => new THREE.Vector3(), []);
  const view = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const canvas = target.current;
    if (!canvas) return;
    const state = useSolar.getState();
    const draw = state.raytrace && state.showOrbits;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(size.width * dpr));
    const height = Math.max(1, Math.round(size.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!draw) return;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = "rgba(226, 177, 90, 0.9)";
    ctx.lineWidth = 1;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const persp = camera as THREE.PerspectiveCamera;
    const tanHalf = Math.tan((persp.fov * Math.PI) / 360);
    const occluders: { x: number; y: number; r: number }[] = [];
    for (const def of BODIES) {
      if (def.kind === "近地天体" || def.kind === "彗星") continue;
      const body = getBody(def.id);
      view.copy(body.position).applyMatrix4(camera.matrixWorldInverse);
      if (view.z >= -camera.near) continue;
      projected.copy(body.position).project(camera);
      const dist = Math.max(0.001, -view.z);
      const span = displayRadius(def.id, def.radius) * (def.id === "saturn" ? 2.35 : 1.2);
      const radius = (span / dist) * (size.height / (2 * tanHalf));
      occluders.push({
        x: (projected.x * 0.5 + 0.5) * size.width,
        y: (-projected.y * 0.5 + 0.5) * size.height,
        r: Math.max(radius, 2.5) + 1.25,
      });
    }
    const covered = (x: number, y: number) => occluders.some((disk) => (x - disk.x) ** 2 + (y - disk.y) ** 2 <= disk.r ** 2);
    const crosses = (x0: number, y0: number, x1: number, y1: number) =>
      occluders.some((disk) => {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = dx * dx + dy * dy;
        const t = len < 1e-6 ? 0 : Math.max(0, Math.min(1, ((disk.x - x0) * dx + (disk.y - y0) * dy) / len));
        const px = x0 + dx * t - disk.x;
        const py = y0 + dy * t - disk.y;
        return px * px + py * py <= disk.r * disk.r;
      });
    for (const path of neoOrbitPaths) {
      ctx.beginPath();
      let drawing = false;
      let prevX = 0;
      let prevY = 0;
      for (const point of path) {
        view.copy(point).applyMatrix4(camera.matrixWorldInverse);
        if (view.z >= -camera.near) {
          drawing = false;
          continue;
        }
        projected.copy(point).project(camera);
        const x = (projected.x * 0.5 + 0.5) * size.width;
        const y = (-projected.y * 0.5 + 0.5) * size.height;
        // A segment can jump across a planet even when both samples sit outside the disk.
        if (covered(x, y) || (drawing && crosses(prevX, prevY, x, y))) {
          drawing = false;
          prevX = x;
          prevY = y;
          continue;
        }
        if (!drawing) {
          ctx.moveTo(x, y);
          drawing = true;
        } else ctx.lineTo(x, y);
        prevX = x;
        prevY = y;
      }
      ctx.stroke();
    }
  });

  return null;
}

function SceneReadySignal() {
  const frames = useRef(0);
  const marked = useRef(false);

  useFrame(() => {
    if (marked.current) return;
    frames.current += 1;
    if (frames.current < 2) return;
    marked.current = true;
    useSceneReady.getState().markSceneReady();
  });

  return null;
}

function CentauriStarSurface({ map, id, clip }: { map: THREE.Texture; id: string; clip?: THREE.Plane }) {
  const limb = id === "proxima" ? 0.38 : id === "alpha-cen-b" ? 0.5 : 0.44;
  const granulation = id === "proxima" ? 0.18 : 0.14;
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uLimb: { value: limb },
        uGrain: { value: granulation },
        uTime: { value: 0 },
        uFlare: { value: id === "proxima" ? 1 : 0.35 },
      },
      clipping: Boolean(clip),
      clippingPlanes: clip ? [clip] : [],
      side: clip ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false,
      vertexShader: `
        #include <common>
        #include <clipping_planes_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
          #include <clipping_planes_vertex>
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <clipping_planes_pars_fragment>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uMap;
        uniform float uLimb;
        uniform float uGrain;
        uniform float uTime;
        uniform float uFlare;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorld;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        void main() {
          #include <clipping_planes_fragment>
          #include <logdepthbuf_fragment>
          vec3 albedo = texture2D(uMap, vUv).rgb;
          float cells = hash(floor(vUv * vec2(180.0, 90.0) + uTime * 0.15));
          albedo *= 1.0 + (cells - 0.5) * uGrain;
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorld);
          float mu = clamp(dot(N, V), 0.0, 1.0);
          float dark = mix(1.0 - uLimb, 1.0, pow(mu, 0.58));
          float rim = pow(1.0 - mu, 2.4) * uFlare;
          vec3 color = albedo * dark * (uFlare > 0.8 ? 1.55 : 1.16) + albedo * rim * 0.22;
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [map, limb, granulation, clip, id]);
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
  });
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" />;
}

function StarGlow({
  radius,
  color,
  extent = 0.16,
  flare = false,
}: {
  radius: number;
  color: string;
  extent?: number;
  flare?: boolean;
}) {
  return (
    <mesh raycast={() => null} renderOrder={2} frustumCulled={false}>
      <sphereGeometry args={[radius * (1 + extent), lowPowerDevice ? 40 : 80, lowPowerDevice ? 24 : 48]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={flare ? 0.22 : 0.16}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}

function FloatingOrigin() {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const controls = useThree((s) => s.controls) as { target: THREE.Vector3 } | null;
  const primed = useRef(false);

  useFrame(() => {
    if (!primed.current) {
      worldCameraPosition.copy(camera.position);
      primed.current = true;
      return;
    }
    syncWorldCamera(camera, controls);
  }, -100);

  useFrame(() => {
    applyFloatingOrigin(scene, camera, controls);
  }, 50);

  useFrame(() => {
    restoreWorldCamera(camera, controls);
  }, 200);

  return null;
}

function HostStarLights() {
  const a = useRef<THREE.PointLight>(null);
  const b = useRef<THREE.PointLight>(null);
  const p = useRef<THREE.PointLight>(null);
  const sun = useRef<THREE.PointLight>(null);
  useLayoutEffect(() => {
    if (a.current) markFloatWorld(a.current);
    if (b.current) markFloatWorld(b.current);
    if (p.current) markFloatWorld(p.current);
    if (sun.current) markFloatWorld(sun.current);
  }, []);
  useFrame(() => {
    sun.current?.position.set(0, 0, 0);
    a.current?.position.copy(getBody("alpha-cen-a").position);
    b.current?.position.copy(getBody("alpha-cen-b").position);
    p.current?.position.copy(getBody("proxima").position);
  });
  return (
    <>
      <pointLight ref={sun} position={[0, 0, 0]} intensity={12} decay={0} color="#fff3e2" />
      <pointLight ref={a} intensity={18} decay={0} distance={420} color="#fff1d2" />
      <pointLight ref={b} intensity={14} decay={0} distance={420} color="#ffd2a0" />
      <pointLight ref={p} intensity={11} decay={0} distance={18} color="#ffb088" />
    </>
  );
}

function SceneContents({ layer, orbits }: { layer: RefObject<HTMLDivElement | null>; orbits: RefObject<HTMLCanvasElement | null> }) {
  const textures = usePlanetTextures();

  return (
    <TextureContext.Provider value={textures}>
      <color attach="background" args={["#07090e"]} />
      <hemisphereLight args={["#b7c6d6", "#120e0c", 0.07]} />
      <ambientLight intensity={0.05} />
      <HostStarLights />
      <FloatingOrigin />
      <Simulator />
      <Sky />
      <OrbitLines />
      <SiriusOrbits />
      {BODIES.map((body) => (
        <BodyView key={body.id} def={body} />
      ))}
      <Asteroids />
      <KuiperBelt />
      <OortCloud />
      <StructureLayer>
        <EarthFleet />
      </StructureLayer>
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping={false}
        rotateSpeed={0.72}
        zoomSpeed={0.85}
        minDistance={0.55}
        maxDistance={16_000_000}
        minPolarAngle={0.08}
        maxPolarAngle={Math.PI - 0.08}
      />
      <LabelProjector layer={layer} />
      <CameraRig />
      <RealtimeRaytrace />
      <NeoOrbitPainter target={orbits} />
      <SceneReadySignal />
    </TextureContext.Provider>
  );
}

export function SolarScene() {
  const layer = useRef<HTMLDivElement>(null);
  const orbits = useRef<HTMLCanvasElement>(null);
  return (
    <div className="stage">
      <Canvas
        className="solar-canvas"
        dpr={lowPowerDevice ? 1 : [1, 1.5]}
        camera={{ position: [90, 240, 480], fov: 46, near: 0.006, far: SCENE_FAR }}
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance", logarithmicDepthBuffer: true }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
        }}
      >
        <Suspense fallback={null}>
          <SceneContents layer={layer} orbits={orbits} />
        </Suspense>
      </Canvas>
      <canvas ref={orbits} className="neo-orbit-layer" />
      <div ref={layer} className="label-layer" />
    </div>
  );
}
