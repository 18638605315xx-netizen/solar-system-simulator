import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { StructureLayer } from "@/components/solar/raytrace";
import { markFloatWorld } from "@/lib/solar/origin";
import { useSolar } from "@/lib/solar/store";
import { lowPowerDevice } from "@/lib/solar/textures";
import {
  SIRIUS_A_ID,
  SIRIUS_B_ID,
  SIRIUS_BARYCENTER,
  writeSiriusOffset,
} from "@/lib/solar/sirius";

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
  uniform vec3 uColor;
  uniform vec3 uHalo;
  uniform float uExtent;
  uniform float uCore;
  uniform float uSoft;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec3 ro = vCamLocal;
    vec3 rd = normalize(vLocal - ro);
    float travel = -dot(ro, rd);
    if (travel < 0.0) discard;
    vec3 impact = ro + rd * travel;
    float rho = length(impact);
    float h = rho / uRadius - 1.0;
    if (h < 0.0015 || h > uExtent) discard;
    float core = exp(-pow(h / uCore, 2.0));
    float halo = exp(-h / max(uExtent * uSoft, 0.001));
    float rim = pow(clamp(h / uExtent, 0.0, 1.0), 0.65);
    vec3 color = mix(uColor, uHalo, rim);
    float alpha = clamp(core * 0.28 + halo * 0.14, 0.0, 0.46);
    if (alpha < 0.016) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

const SPIKE_VERT = `
  varying vec2 vUv;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const SPIKE_FRAG = `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uGain;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float axis = min(abs(p.x), abs(p.y));
    float diag = min(abs(p.x - p.y), abs(p.x + p.y)) * 0.72;
    float spike = exp(-axis * 28.0) + 0.45 * exp(-diag * 34.0);
    float falloff = pow(1.0 - r, 1.35);
    float alpha = clamp(spike * falloff * uGain, 0.0, 0.42);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function SiriusSpikes({ radius, color, gain }: { radius: number; color: string; gain: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const camera = useThree((s) => s.camera);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uGain: { value: gain },
        },
        vertexShader: SPIKE_VERT,
        fragmentShader: SPIKE_FRAG,
      }),
    [color, gain],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    mesh.current?.quaternion.copy(camera.quaternion);
  });
  return (
    <mesh ref={mesh} renderOrder={3} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[radius * 7.2, radius * 7.2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

export function SiriusGlow({
  radius,
  variant,
}: {
  radius: number;
  variant: "a" | "b";
}) {
  const starA = variant === "a";
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        toneMapped: false,
        uniforms: {
          uRadius: { value: radius },
          uColor: { value: new THREE.Color(starA ? "#d7e6ff" : "#f4f7ff") },
          uHalo: { value: new THREE.Color(starA ? "#8fb4ff" : "#b9a8ff") },
          uExtent: { value: starA ? 0.34 : 0.28 },
          uCore: { value: starA ? 0.028 : 0.016 },
          uSoft: { value: starA ? 0.42 : 0.3 },
        },
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
      }),
    [radius, starA],
  );
  const outer = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        toneMapped: false,
        uniforms: {
          uRadius: { value: radius },
          uColor: { value: new THREE.Color(starA ? "#c5d8ff" : "#ece8ff") },
          uHalo: { value: new THREE.Color(starA ? "#6f97ea" : "#9d8dff") },
          uExtent: { value: starA ? 0.72 : 0.5 },
          uCore: { value: starA ? 0.08 : 0.04 },
          uSoft: { value: starA ? 0.55 : 0.38 },
        },
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
      }),
    [radius, starA],
  );
  useEffect(
    () => () => {
      material.dispose();
      outer.dispose();
    },
    [material, outer],
  );
  const segments = lowPowerDevice ? 48 : 96;
  return (
    <>
      <mesh renderOrder={2} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[radius * (1 + (starA ? 0.34 : 0.28)), segments, Math.round(segments * 0.62)]} />
        <primitive object={material} attach="material" />
      </mesh>
      <mesh renderOrder={2} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[radius * (1 + (starA ? 0.72 : 0.5)), segments, Math.round(segments * 0.62)]} />
        <primitive object={outer} attach="material" />
      </mesh>
      {starA ? <SiriusSpikes radius={radius} color="#dce8ff" gain={0.28} /> : <SiriusSpikes radius={radius} color="#efeaff" gain={0.1} />}
    </>
  );
}

function makeSiriusOrbit(component: "a" | "b", color: string) {
  const points: THREE.Vector3[] = [];
  const sample = new THREE.Vector3();
  const segments = 720;
  for (let i = 0; i <= segments; i += 1) {
    writeSiriusOffset(component, (i / segments) * Math.PI * 2, sample, "true");
    points.push(sample.clone());
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.78,
  });
  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  line.position.copy(SIRIUS_BARYCENTER);
  markFloatWorld(line);
  return line;
}

export function SiriusOrbits() {
  const show = useSolar((s) => s.showOrbits);
  const lines = useMemo(
    () => [makeSiriusOrbit("a", "#d5e4ff"), makeSiriusOrbit("b", "#eef3ff")],
    [],
  );
  const bary = useRef(SIRIUS_BARYCENTER);

  useEffect(
    () => () => {
      for (const line of lines) {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
    },
    [lines],
  );

  useFrame(() => {
    for (const line of lines) line.position.copy(bary.current);
  });

  if (!show) return null;
  return (
    <StructureLayer>
      {lines.map((line) => (
        <primitive key={line.uuid} object={line} />
      ))}
    </StructureLayer>
  );
}

export function SiriusSurface({
  map,
  variant,
  clip,
}: {
  map: THREE.Texture;
  variant: "a" | "b";
  clip?: THREE.Plane;
}) {
  const starA = variant === "a";
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uLimb: { value: starA ? 0.52 : 0.4 },
        uLimbPower: { value: starA ? 0.48 : 0.62 },
        uContrast: { value: starA ? 1.55 : 1.7 },
        uGain: { value: starA ? 0.98 : 0.92 },
        uShoulder: { value: starA ? 0.28 : 0.24 },
        uGrain: { value: starA ? 1 : 1.35 },
        uTint: { value: new THREE.Color(starA ? "#e7f0ff" : "#f7f8ff") },
      },
      clipping: Boolean(clip),
      clippingPlanes: clip ? [clip] : [],
      side: clip ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false,
      vertexShader: `
        #include <clipping_planes_pars_vertex>
        #include <common>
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
        #include <clipping_planes_pars_fragment>
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D uMap;
        uniform float uLimb;
        uniform float uLimbPower;
        uniform float uContrast;
        uniform float uGain;
        uniform float uShoulder;
        uniform float uGrain;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorld;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
        }
        void main() {
          #include <clipping_planes_fragment>
          #include <logdepthbuf_fragment>
          vec3 albedo = texture2D(uMap, vUv).rgb;
          float luma = dot(albedo, vec3(0.30, 0.59, 0.11));
          albedo = mix(vec3(luma), albedo, 1.12);
          albedo = clamp((albedo - 0.5) * uContrast + 0.5, 0.0, 1.0);
          float cells = noise(vUv * vec2(210.0, 105.0) * uGrain);
          float fine = noise(vUv * vec2(520.0, 260.0) * uGrain);
          albedo *= 0.84 + 0.22 * cells + 0.10 * fine;
          albedo *= uTint;
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorld);
          float mu = clamp(dot(N, V), 0.0, 1.0);
          float dark = mix(1.0 - uLimb, 1.0, pow(mu, uLimbPower));
          vec3 color = albedo * dark * uGain;
          color = color / (vec3(1.0) + color * uShoulder);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [map, starA, clip]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" />;
}

export function isSiriusId(id: string) {
  return id === SIRIUS_A_ID || id === SIRIUS_B_ID;
}
