import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { STRUCTURE_LAYER } from "@/components/solar/raytrace";
import { CRAFTS, craftPosition, craftTangent, isCraft, isCraftGroup, type Craft } from "@/lib/solar/satellites";
import { getBody } from "@/lib/solar/sim";
import { useSolar } from "@/lib/solar/store";
import { markFloatWorld } from "@/lib/solar/origin";

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const radial = new THREE.Vector3();
const side = new THREE.Vector3();
const bin = new THREE.Vector3();
const origin = new THREE.Vector3();
const basis = new THREE.Matrix4();
const outward = new THREE.Vector3();
const look = new THREE.Vector3();

const SCALE: Record<Craft["marker"], number> = {
  iss: 0.07,
  tiangong: 0.062,
  hubble: 0.042,
  obs: 0.036,
  geo: 0.038,
  nav: 0.03,
  webb: 0.052,
};

const MODEL_URL: Record<string, string> = {
  iss: "/__cursor/assets/craft/iss.glb",
  tiangong: "/__cursor/assets/craft/tiangong.glb",
  hubble: "/__cursor/assets/craft/hubble.glb",
  jwst: "/__cursor/assets/craft/jwst.glb",
  landsat9: "/__cursor/assets/craft/landsat.glb",
  sentinel2a: "/__cursor/assets/craft/landsat.glb",
  gaofen7: "/__cursor/assets/craft/aqua.glb",
  fengyun3: "/__cursor/assets/craft/aqua.glb",
  fengyun4a: "/__cursor/assets/craft/goes.glb",
  goes16: "/__cursor/assets/craft/goes.glb",
  nav: "/__cursor/assets/craft/nav.glb",
};

function modelFor(craft: Craft) {
  if (craft.group) return MODEL_URL.nav;
  return MODEL_URL[craft.id] ?? MODEL_URL.nav;
}

function makeOrbit(craft: Craft) {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 128; i += 1) {
    const angle = (i / 128) * Math.PI * 2;
    const x = Math.cos(angle) * craft.radius;
    const z0 = Math.sin(angle) * craft.radius;
    const point = new THREE.Vector3(x, z0 * Math.sin(craft.inc), z0 * Math.cos(craft.inc));
    if (craft.node) point.applyAxisAngle(Y_AXIS, craft.node);
    points.push(point);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const opacity = craft.marker === "iss" || craft.marker === "tiangong" ? 0.78 : 0.36;
  const material = new THREE.LineBasicMaterial({ color: craft.swatch, transparent: true, opacity });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  line.userData.opacity = opacity;
  return line;
}

function related(id: string | null) {
  if (!id) return false;
  return CRAFTS.some((craft) => craft.id === id || craft.group === id);
}

export function EarthFleet() {
  const { camera } = useThree();
  const root = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Group>(null);
  const modelsOn = useRef(false);
  const [, setModelEpoch] = useState(0);
  const lines = useMemo(() => {
    const seen = new Set<string>();
    return CRAFTS.filter((craft) => craft.anchor !== "l2").filter((craft) => {
      const key = `${craft.group ?? craft.id}-${craft.node.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map((craft) => ({ id: craft.id, group: craft.group, line: makeOrbit(craft) }));
  }, []);
  const haloLine = useMemo(() => {
    const webb = CRAFTS.find((craft) => craft.id === "jwst");
    const radius = webb?.radius ?? 0.085;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i += 1) {
      const angle = (i / 96) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius * 0.62));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: "#e4b15a", transparent: true, opacity: 0.8 });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    return line;
  }, []);

  useEffect(
    () => () => {
      lines.forEach(({ line }) => {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      });
      haloLine.geometry.dispose();
      (haloLine.material as THREE.Material).dispose();
    },
    [lines, haloLine],
  );

  useLayoutEffect(() => {
    if (root.current) markFloatWorld(root.current);
    if (halo.current) markFloatWorld(halo.current);
  }, []);

  useFrame(() => {
    const earth = getBody("earth").position;
    const state = useSolar.getState();
    const wantModels = state.topic === "fleet" || isCraft(state.selectedId) || isCraftGroup(state.selectedId) || camera.position.distanceTo(earth) < 10;
    if (wantModels !== modelsOn.current) {
      modelsOn.current = wantModels;
      setModelEpoch((value) => value + 1);
    }
    root.current?.traverse((obj) => obj.layers.enable(STRUCTURE_LAYER));
    halo.current?.traverse((obj) => obj.layers.enable(STRUCTURE_LAYER));
    root.current?.position.copy(earth);
    radial.copy(earth);
    if (radial.lengthSq() < 1e-6) radial.set(1, 0, 0);
    radial.normalize();
    side.set(0, 1, 0).cross(radial);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(radial);
    side.normalize();
    bin.crossVectors(radial, side);
    origin.copy(earth).addScaledVector(radial, 1.22);
    if (halo.current) {
      halo.current.matrixAutoUpdate = true;
      basis.makeBasis(side, radial, bin);
      halo.current.quaternion.setFromRotationMatrix(basis);
      halo.current.position.copy(origin);
    }
    const near = camera.position.distanceTo(earth) < 8;
    const show = state.showOrbits && (state.topic === "fleet" || near || related(state.selectedId));
    for (const item of lines) {
      const hot = state.selectedId === item.id || (!!item.group && state.selectedId === item.group);
      item.line.visible = show || hot;
      (item.line.material as THREE.LineBasicMaterial).opacity = hot ? 0.95 : (item.line.userData.opacity as number);
    }
    haloLine.visible = show || state.selectedId === "jwst";
  });

  return (
    <>
      <group ref={root}>
        {lines.map((item) => (
          <primitive key={item.id} object={item.line} />
        ))}
      </group>
      <group ref={halo}>
        <primitive object={haloLine} />
      </group>
      {modelsOn.current ? (
        <Suspense fallback={null}>
          {CRAFTS.map((craft) => (
            <CraftMarker key={craft.id} craft={craft} />
          ))}
        </Suspense>
      ) : null}
    </>
  );
}

function CraftMarker({ craft }: { craft: Craft }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if (ref.current) markFloatWorld(ref.current);
  }, []);
  useFrame(() => {
    const node = ref.current;
    if (!node) return;
    node.traverse((obj) => obj.layers.enable(STRUCTURE_LAYER));
    node.position.copy(craftPosition(craft.id));
    node.scale.setScalar(SCALE[craft.marker]);
    if (craft.marker === "webb") {
      radial.copy(getBody("earth").position).normalize();
      node.quaternion.setFromUnitVectors(UP, radial);
      return;
    }
    outward.copy(node.position).sub(getBody("earth").position);
    if (outward.lengthSq() < 1e-8) outward.set(0, 1, 0);
    outward.normalize();
    node.up.copy(outward);
    look.copy(node.position).add(craftTangent(craft.id));
    node.lookAt(look);
  });
  return (
    <group
      ref={ref}
      onClick={(event) => {
        event.stopPropagation();
        useSolar.getState().select(craft.id);
      }}
    >
      <group rotation={craft.id === "jwst" ? [Math.PI, 0.4, 0] : [0, 0, 0]}>
        <Spacecraft url={modelFor(craft)} align={craft.id !== "jwst"} />
      </group>
    </group>
  );
}


function Spacecraft({ url, align }: { url: string; align: boolean }) {
  const { scene } = useGLTF(url);
  const object = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      }
    });
    clone.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const max = Math.max(size.x, size.y, size.z) || 1;
    const fitted = new THREE.Group();
    fitted.add(clone);
    fitted.scale.setScalar(1 / max);
    fitted.position.copy(center).multiplyScalar(-1 / max);
    const aligned = new THREE.Group();
    aligned.add(fitted);
    if (align) {
      if (size.x >= size.y && size.x >= size.z) aligned.rotation.y = Math.PI / 2;
      else if (size.y >= size.x && size.y >= size.z) aligned.rotation.x = Math.PI / 2;
    }
    return aligned;
  }, [align, scene]);
  return <primitive object={object} />;
}
