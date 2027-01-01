import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { useSceneReady } from "@/lib/solar/ready";

const FADE_MS = 640;
const IDLE_TIMEOUT_MS = 45000;
const HARD_TIMEOUT_MS = 90000;
const HOLE_SRC = "/__cursor/assets/loading/gargantua-hd.webp";

/** Fitted to the dark event-horizon rim in gargantua-hd.jpg (1280×720). */
const HORIZON = { cx: 639.69, cy: 334.68, r: 102.09 };
const ARC_LEN = Math.PI * HORIZON.r;

function statusText(item: string, active: boolean, sceneReady: boolean, timedOut: boolean) {
  if (timedOut && !sceneReady) return "部分数据仍在载入，先打开观测台";
  if (sceneReady) return "观测台已就绪";
  if (!item && !active) return "正在展开观测台";
  if (!active) return "正在点亮轨道";
  if (item.includes("/sky/")) return "正在载入星空";
  if (item.includes("saturn-ring")) return "正在载入土星环";
  if (item.includes("/neo/")) return "正在载入近地天体";
  if (item.includes("/planets/")) return "正在载入行星表面";
  if (item.includes("/craft/")) return "正在载入航天器";
  return "正在载入观测数据";
}

function horizonTip(progress: number) {
  const theta = Math.PI * (1 + progress);
  return {
    x: HORIZON.cx + HORIZON.r * Math.cos(theta),
    y: HORIZON.cy + HORIZON.r * Math.sin(theta),
  };
}

function GargantuaStage({ percent }: { percent: number }) {
  const [portrait, setPortrait] = useState(false);
  const [ready, setReady] = useState(false);
  const progress = Math.max(0, Math.min(1, percent / 100));
  const tip = horizonTip(progress);
  const arcPath = `M ${HORIZON.cx - HORIZON.r} ${HORIZON.cy} A ${HORIZON.r} ${HORIZON.r} 0 0 1 ${HORIZON.cx + HORIZON.r} ${HORIZON.cy}`;

  useEffect(() => {
    const media = window.matchMedia("(orientation: portrait)");
    const sync = () => setPortrait(media.matches || window.innerHeight > window.innerWidth);
    sync();
    media.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (!cancelled) setReady(true);
    };
    image.onerror = () => {
      if (!cancelled) setReady(false);
    };
    image.src = HOLE_SRC;
    if (image.complete && image.naturalWidth > 0) setReady(true);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <svg
      className={ready ? "load-stage is-ready" : "load-stage"}
      viewBox="0 0 1280 720"
      preserveAspectRatio={portrait ? "xMidYMid meet" : "xMidYMid slice"}
      aria-hidden="true"
    >
      <defs>
        <filter id="horizon-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.4" result="bloom" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="7.2" result="halo" />
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="bloom" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <image
        href={HOLE_SRC}
        x="0"
        y="0"
        width="1280"
        height="720"
        preserveAspectRatio="xMidYMid meet"
      />
      <path className="load-horizon-track" d={arcPath} />
      <path
        className="load-horizon-arc"
        d={arcPath}
        strokeDasharray={ARC_LEN}
        strokeDashoffset={ARC_LEN * (1 - progress)}
        filter="url(#horizon-glow)"
      />
      <circle
        className={percent >= 1 ? "load-horizon-dot is-on" : "load-horizon-dot"}
        cx={tip.x}
        cy={tip.y}
        r="4.2"
        filter="url(#horizon-glow)"
      />
    </svg>
  );
}

export function LoadScreen() {
  const sceneReady = useSceneReady((state) => state.sceneReady);
  const { active, loaded, total, item } = useProgress();
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const shown = useRef(0);
  const lastAdvance = useRef(Date.now());

  useEffect(() => {
    lastAdvance.current = Date.now();
  }, [loaded, active, sceneReady]);

  const raw = sceneReady ? 100 : total > 0 ? Math.min(96, (loaded / total) * 96) : 0;
  shown.current = Math.max(shown.current, raw);
  const percent = Math.round(shown.current);
  const label = statusText(item, active, sceneReady, timedOut);

  useEffect(() => {
    const hard = window.setTimeout(() => setTimedOut(true), HARD_TIMEOUT_MS);
    const idle = window.setInterval(() => {
      if (Date.now() - lastAdvance.current >= IDLE_TIMEOUT_MS) setTimedOut(true);
    }, 1000);
    return () => {
      window.clearTimeout(hard);
      window.clearInterval(idle);
    };
  }, []);

  useEffect(() => {
    if (!sceneReady && !timedOut) return;
    setLeaving(true);
    const hide = window.setTimeout(() => setGone(true), FADE_MS);
    return () => window.clearTimeout(hide);
  }, [sceneReady, timedOut]);

  if (gone) return null;

  return (
    <div
      className={leaving ? "load-screen is-leaving" : "load-screen"}
      role="status"
      aria-live="polite"
      aria-busy={!leaving}
      aria-label="观测台加载"
    >
      <GargantuaStage percent={percent} />
      <div className="load-chrome">
        <div className="load-heading">
          <p className="eyebrow">Celestia</p>
          <h1>天枢</h1>
        </div>
        <div className="load-footer">
          <p className="load-status">{label}</p>
          <p className="load-percent">{percent}%</p>
        </div>
      </div>
    </div>
  );
}
