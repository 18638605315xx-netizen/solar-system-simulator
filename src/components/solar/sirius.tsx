import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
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
  void main() {
    vLocal = position;
    vec3 camWorld = cameraPosition - modelMatrix[3].xyz;
    vCamLocal = vec3(
      dot(camWorld, modelMatrix[0].xyz),
      dot(camWorld, modelMatrix[1].xyz),
      dot(camWorld, modelMatrix[2].xyz)
    );
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAG = `
  varying vec3 vLocal;
  varying vec3 vCamLocal;
  uniform float uRadius;
  uniform vec3 uColor;
  uniform float uExtent;
  void main() {
    vec3 ro = vCamLocal;
    vec3 rd = normalize(vLocal - ro);
    float travel = -dot(ro, rd);
    if (travel < 0.0) discard;
    vec3 impact = ro + rd * travel;
    float rho = length(impact);
    float h = rho / uRadius - 1.0;
    if (h < 0.002 || h > uExtent) discard;
    float inner = exp(-pow(h / 0.018, 2.0));
    float halo = exp(-h / (uExtent * 0.38));
    float alpha = clamp(inner * 0.22 + halo * 0.16, 0.0, 0.5);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export function SiriusGlow({ radius, color, extent }: { radius: number; color: string; extent: number }) {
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
          uColor: { value: new THREE.Color(color) },
          uExtent: { value: extent },
        },
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
      }),
    [radius, color, extent],
  );
  useEffect(() => () => material.dispose(), [material]);
  const segments = lowPowerDevice ? 40 : 72;
  return (
    <mesh renderOrder={2} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[radius * (1 + extent), segments, Math.round(segments * 0.62)]} />
      <primitive object={material} attach="material" />
    </mesh>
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
  limb,
  clip,
}: {
  map: THREE.Texture;
  limb: number;
  clip?: THREE.Plane;
}) {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uLimb: { value: limb },
      },
      clipping: Boolean(clip),
      clippingPlanes: clip ? [clip] : [],
      side: clip ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false,
      vertexShader: `
        #include <clipping_planes_pars_vertex>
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
        }
      `,
      fragmentShader: `
        #include <clipping_planes_pars_fragment>
        uniform sampler2D uMap;
        uniform float uLimb;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorld;
        void main() {
          #include <clipping_planes_fragment>
          vec3 albedo = texture2D(uMap, vUv).rgb;
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorld);
          float mu = clamp(dot(N, V), 0.0, 1.0);
          float dark = mix(1.0 - uLimb, 1.0, pow(mu, 0.55));
          gl_FragColor = vec4(albedo * dark * 1.18, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }, [map, limb, clip]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" />;
}

export function isSiriusId(id: string) {
  return id === SIRIUS_A_ID || id === SIRIUS_B_ID;
}
