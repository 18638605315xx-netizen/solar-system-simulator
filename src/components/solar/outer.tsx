import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { MARS_OMEGA } from "@/lib/solar/bodies";
import { useSolar } from "@/lib/solar/store";
import { lowPowerDevice, textureUrl } from "@/lib/solar/textures";
import { StructureLayer } from "@/components/solar/raytrace";
import { originUniform } from "@/lib/solar/origin";

const AU = 6;
const DEG = Math.PI / 180;
const KBO_ROCKS = lowPowerDevice ? 200 : 1800;
const KBO_POINTS = lowPowerDevice ? 1200 : 16000;
const HILLS_POINTS = lowPowerDevice ? 1500 : 24000;
const OUTER_POINTS = lowPowerDevice ? 2200 : 52000;
const DETACHED_POINTS = lowPowerDevice ? 250 : 2200;

type PopOrbit = {
  axis: number;
  angle: number;
  speed: number;
  inc: number;
  node: number;
  peri: number;
  ecc: number;
  spin: number;
  color: [number, number, number];
  size: number;
  alpha: number;
};

function gauss() {
  const u = Math.max(1e-4, Math.random());
  return Math.max(-2.4, Math.min(2.4, Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * Math.random())));
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function jitter(color: [number, number, number], amount = 0.07): [number, number, number] {
  const shift = (Math.random() - 0.5) * amount;
  return [clamp01(color[0] + shift), clamp01(color[1] + shift * 0.85), clamp01(color[2] + shift * 0.7)];
}

function meanMotion(au: number) {
  return MARS_OMEGA * (1.52 / Math.max(au, 0.2)) ** 1.5;
}

function pack(
  au: number,
  ecc: number,
  inc: number,
  angle: number,
  color: [number, number, number],
  size: number,
  alpha: number,
  spin: number,
  peri: number,
): PopOrbit {
  return {
    axis: au * AU,
    angle,
    speed: meanMotion(au),
    inc,
    node: Math.random() * Math.PI * 2,
    peri,
    ecc,
    spin,
    color,
    size,
    alpha,
  };
}

function sampleKuiper(): PopOrbit {
  const roll = Math.random();
  const klass = roll < 0.24 ? "cold" : roll < 0.52 ? "hot" : roll < 0.68 ? "plutino" : roll < 0.75 ? "twotino" : roll < 0.8 ? "fivetwo" : "scattered";
  let au = 44;
  let ecc = 0.05;
  let inc = 0.02;
  let angle = Math.random() * Math.PI * 2;
  let color: [number, number, number] = [0.62, 0.58, 0.52];
  let size = 1.6;
  let alpha = 0.58;
  if (klass === "cold") {
    if (Math.random() < 0.7) au = 44 + gauss() * 0.38;
    else au = 42.3 + Math.random() * 3.6;
    au = Math.max(42.1, Math.min(46.2, au));
    ecc = Math.min(Math.abs(gauss()) * 0.035, 0.1);
    inc = Math.min(Math.abs(gauss()) * 2.2 * DEG, 6.5 * DEG);
    color = jitter([0.72, 0.32, 0.24], 0.08);
    size = 3.05;
    alpha = 0.92;
  } else if (klass === "hot") {
    au = 41.9 + Math.random() * 4.2;
    ecc = Math.min(0.05 + Math.abs(gauss()) * 0.07, 0.22);
    inc = Math.min(Math.abs(gauss()) * 14 * DEG, 34 * DEG);
    const ice = Math.random() < 0.04;
    color = ice ? jitter([0.86, 0.9, 0.93], 0.04) : jitter([0.64, 0.6, 0.54], 0.08);
    size = ice ? 2.7 : 1.9;
    alpha = ice ? 0.9 : 0.5;
  } else if (klass === "plutino") {
    au = 39.4 + gauss() * 0.07;
    ecc = 0.1 + Math.random() * 0.16;
    inc = Math.min(Math.abs(gauss()) * 12 * DEG, 32 * DEG);
    color = jitter([0.66, 0.46, 0.36], 0.08);
    size = 2.25;
    alpha = 0.76;
  } else if (klass === "twotino") {
    au = 47.73 + gauss() * 0.08;
    ecc = 0.08 + Math.random() * 0.14;
    inc = Math.min(Math.abs(gauss()) * 11 * DEG, 30 * DEG);
    color = jitter([0.6, 0.4, 0.32], 0.07);
    size = 2.1;
    alpha = 0.72;
  } else if (klass === "fivetwo") {
    au = 55.39 + gauss() * 0.1;
    ecc = 0.12 + Math.random() * 0.12;
    inc = Math.min(Math.abs(gauss()) * 10 * DEG, 28 * DEG);
    color = jitter([0.58, 0.48, 0.4], 0.06);
    size = 1.9;
    alpha = 0.64;
  } else {
    const u = Math.random();
    au = 50 * (180 / 50) ** u;
    const peri = 32 + Math.random() * 6.5;
    ecc = Math.min(0.7, Math.max(0.15, 1 - peri / au));
    inc = Math.min(Math.abs(gauss()) * 16 * DEG, 52 * DEG);
    angle = Math.PI + (Math.random() - 0.5) * 1.7;
    color = jitter([0.5, 0.48, 0.46], 0.07);
    size = 2.05;
    alpha = 0.55;
  }
  const hours = 4 + Math.random() * 16;
  return pack(au, ecc, inc, angle, color, size, alpha, meanMotion(1.52) * (24 / hours), Math.random() * Math.PI * 2);
}

function sampleRadius(inner: number, outer: number) {
  const a = inner ** -0.5;
  const b = outer ** -0.5;
  const inv = a + (b - a) * Math.random();
  return 1 / (inv * inv);
}

function sampleCloud(kind: "hills" | "outer" | "detached"): PopOrbit {
  const radius = kind === "detached" ? 250 * (2000 / 250) ** Math.random() : kind === "hills" ? sampleRadius(2000, 20000) : sampleRadius(20000, 100000);
  let ecc = kind === "detached" ? 0.4 + Math.random() * 0.28 : kind === "outer" ? 0.25 + Math.random() * 0.4 : 0.2 + Math.random() * 0.35;
  ecc = Math.min(ecc, 0.72);
  const angle = Math.PI + (Math.random() - 0.5) * (kind === "outer" ? 0.9 : kind === "hills" ? 1.35 : 1.2);
  const au = (radius * (1 + ecc * Math.cos(angle))) / (1 - ecc * ecc);
  const peri = Math.random() * Math.PI * 2;
  let inc = 0.4;
  if (kind === "outer") inc = Math.acos(Math.random() * 2 - 1);
  else if (kind === "detached") inc = Math.min(Math.abs(gauss()) * 16 * DEG, 0.9);
  else {
    const t = Math.min(1, Math.max(0, Math.log(radius / 2000) / Math.log(10)));
    inc = Math.random() < t * 0.85 ? Math.acos(Math.random() * 2 - 1) : Math.min(Math.abs(gauss()) * (18 + t * 22) * DEG, 1.15);
  }
  let color: [number, number, number];
  let size = 1.7;
  let alpha = 0.66;
  if (kind === "detached") {
    const roll = Math.random();
    color =
      roll < 0.45
        ? jitter([0.66, 0.24, 0.16], 0.035)
        : roll < 0.75
          ? jitter([0.48, 0.26, 0.18], 0.03)
          : jitter([0.4, 0.37, 0.34], 0.025);
    size = 1.2;
    alpha = 0.95;
  } else if (kind === "hills") {
    color = jitter([0.4, 0.38, 0.35], 0.03);
    size = 1.15;
    alpha = 0.4;
  } else {
    color = jitter([0.58, 0.6, 0.62], 0.03);
    size = 1.65;
    alpha = 0.62;
  }
  return pack(au, ecc, inc, angle, color, size, alpha, 0, peri);
}

const ORBIT_PREFIX = `
attribute float aAxis;
attribute float aAngle;
attribute float aSpeed;
attribute float aInc;
attribute float aNode;
attribute float aPeri;
attribute float aEcc;
attribute float aSpin;
uniform float uTime;
`;

const ORBIT_GLSL = `
float ang = aAngle + uTime * aSpeed;
float c = cos(ang);
float s = sin(ang);
float radial = aAxis * (1.0 - aEcc * aEcc) / max(0.22, 1.0 + aEcc * c);
float cw = cos(aPeri);
float sw = sin(aPeri);
vec2 planar = vec2(radial * c, radial * s);
vec2 turned = vec2(planar.x * cw - planar.y * sw, planar.x * sw + planar.y * cw);
float ci = cos(aInc);
float si = sin(aInc);
float cn = cos(aNode);
float sn = sin(aNode);
vec3 tilted = vec3(turned.x, turned.y * si, turned.y * ci);
vec3 orb = vec3(tilted.x * cn + tilted.z * sn, tilted.y, -tilted.x * sn + tilted.z * cn);
`;

function attachOrbit(geometry: THREE.BufferGeometry, orbits: PopOrbit[], instanced: boolean) {
  const count = orbits.length;
  const axis = new Float32Array(count);
  const angle = new Float32Array(count);
  const speed = new Float32Array(count);
  const inc = new Float32Array(count);
  const node = new Float32Array(count);
  const peri = new Float32Array(count);
  const ecc = new Float32Array(count);
  const spin = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  orbits.forEach((orbit, index) => {
    axis[index] = orbit.axis;
    angle[index] = orbit.angle;
    speed[index] = orbit.speed;
    inc[index] = orbit.inc;
    node[index] = orbit.node;
    peri[index] = orbit.peri;
    ecc[index] = orbit.ecc;
    spin[index] = orbit.spin;
    color[index * 3] = orbit.color[0];
    color[index * 3 + 1] = orbit.color[1];
    color[index * 3 + 2] = orbit.color[2];
    size[index] = orbit.size;
    alpha[index] = orbit.alpha;
  });
  const Attribute = instanced ? THREE.InstancedBufferAttribute : THREE.BufferAttribute;
  geometry.setAttribute("aAxis", new Attribute(axis, 1));
  geometry.setAttribute("aAngle", new Attribute(angle, 1));
  geometry.setAttribute("aSpeed", new Attribute(speed, 1));
  geometry.setAttribute("aInc", new Attribute(inc, 1));
  geometry.setAttribute("aNode", new Attribute(node, 1));
  geometry.setAttribute("aPeri", new Attribute(peri, 1));
  geometry.setAttribute("aEcc", new Attribute(ecc, 1));
  geometry.setAttribute("aSpin", new Attribute(spin, 1));
  geometry.setAttribute("aColor", new Attribute(color, 3));
  geometry.setAttribute("aSize", new Attribute(size, 1));
  geometry.setAttribute("aAlpha", new Attribute(alpha, 1));
}

function rockGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position;
  let state = 0x51ed;
  const rnd = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < position.count; i += 1) {
    position.setXYZ(i, position.getX(i) * (0.72 + rnd() * 0.5), position.getY(i) * (0.66 + rnd() * 0.55), position.getZ(i) * (0.7 + rnd() * 0.5));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function pointMaterial(uniforms: { uTime: { value: number } }, depthCue: boolean) {
  const cue = depthCue
    ? `float dist = max(length(mv.xyz), 1.0);
        float falloff = pow(320000.0 / dist, 0.22);
        vAlpha = aAlpha * clamp(pow(320000.0 / dist, 0.1), 0.7, 1.0);
        gl_PointSize = aSize * clamp(falloff, 0.92, 1.35);`
    : `vAlpha = aAlpha;
        gl_PointSize = aSize;`;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uOrigin: originUniform },
    vertexShader: `
      ${ORBIT_PREFIX}
      uniform vec3 uOrigin;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        ${ORBIT_GLSL}
        vColor = aColor;
        vec4 mv = viewMatrix * vec4(orb - uOrigin, 1.0);
        gl_Position = projectionMatrix * mv;
        ${cue}
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float edge = ${depthCue ? "0.46" : "0.12"};
        gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(edge, 0.5, d)));
      }
    `,
  });
}

function makePoints(orbits: PopOrbit[], uniforms: { uTime: { value: number } }, depthCue = false) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(orbits.length * 3), 3));
  attachOrbit(geometry, orbits, false);
  return { geometry, material: pointMaterial(uniforms, depthCue) };
}

export function KuiperBelt() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const map = useLoader(THREE.TextureLoader, textureUrl("/planets/kbo.jpg"));
  useLayoutEffect(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = lowPowerDevice ? 2 : 4;
    map.generateMipmaps = !lowPowerDevice;
    map.minFilter = lowPowerDevice ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
  }, [map]);
  const catalog = useMemo(() => {
    const rocks: PopOrbit[] = [];
    const dust: PopOrbit[] = [];
    for (let i = 0; i < KBO_ROCKS; i += 1) rocks.push(sampleKuiper());
    for (let i = 0; i < KBO_POINTS; i += 1) dust.push(sampleKuiper());
    const geometry = rockGeometry();
    attachOrbit(geometry, rocks, true);
    const points = makePoints(dust, uniforms);
    return { geometry, count: rocks.length, points };
  }, [uniforms]);

  useEffect(
    () => () => {
      catalog.geometry.dispose();
      catalog.points.geometry.dispose();
      catalog.points.material.dispose();
      map.dispose();
    },
    [catalog, map],
  );

  useFrame((_, raw) => {
    const state = useSolar.getState();
    uniforms.uTime.value += state.paused ? 0 : Math.min(raw, 0.05) * state.speed;
  });

  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const current = mesh.current;
    if (!current) return;
    const dummy = new THREE.Object3D();
    const color = catalog.geometry.getAttribute("aColor");
    const tint = new THREE.Color();
    for (let i = 0; i < catalog.count; i += 1) {
      const power = Math.random();
      const size = Math.min(0.04, 0.008 / Math.pow(Math.max(power, 0.045), 0.4));
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      dummy.scale.set(size * (0.75 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.7), size * (0.72 + Math.random() * 0.5));
      dummy.updateMatrix();
      current.setMatrixAt(i, dummy.matrix);
      tint.setRGB(color.getX(i), color.getY(i), color.getZ(i), THREE.SRGBColorSpace);
      current.setColorAt(i, tint);
    }
    current.instanceMatrix.needsUpdate = true;
    if (current.instanceColor) current.instanceColor.needsUpdate = true;
  }, [catalog]);

  return (
    <StructureLayer>
      <instancedMesh ref={mesh} args={[catalog.geometry, undefined, catalog.count]} frustumCulled={false}>
        <meshStandardMaterial
          map={map}
          roughness={0.9}
          metalness={0}
          onBeforeCompile={(shader) => {
            shader.uniforms.uTime = uniforms.uTime;
            shader.uniforms.uOrigin = originUniform;
            shader.vertexShader = shader.vertexShader
              .replace("#include <common>", `#include <common>\nuniform vec3 uOrigin;\n${ORBIT_PREFIX}`)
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
                ${ORBIT_GLSL}
                mvPosition.xyz += orb - uOrigin;
                mvPosition = modelViewMatrix * mvPosition;
                gl_Position = projectionMatrix * mvPosition;
                `,
              );
          }}
        />
      </instancedMesh>
      <points geometry={catalog.points.geometry} material={catalog.points.material} frustumCulled={false} />
    </StructureLayer>
  );
}

export function OortCloud() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const cloud = useMemo(() => {
    const orbits: PopOrbit[] = [];
    for (let i = 0; i < DETACHED_POINTS; i += 1) orbits.push(sampleCloud("detached"));
    for (let i = 0; i < HILLS_POINTS; i += 1) orbits.push(sampleCloud("hills"));
    for (let i = 0; i < OUTER_POINTS; i += 1) orbits.push(sampleCloud("outer"));
    return makePoints(orbits, uniforms, true);
  }, [uniforms]);

  useEffect(
    () => () => {
      cloud.geometry.dispose();
      cloud.material.dispose();
    },
    [cloud],
  );

  useFrame((_, raw) => {
    const state = useSolar.getState();
    uniforms.uTime.value += state.paused ? 0 : Math.min(raw, 0.05) * state.speed;
  });

  return (
    <StructureLayer>
      <points geometry={cloud.geometry} material={cloud.material} frustumCulled={false} />
    </StructureLayer>
  );
}
