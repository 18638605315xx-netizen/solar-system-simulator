import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { useSceneReady } from "@/lib/solar/ready";

const FADE_MS = 640;
const IDLE_TIMEOUT_MS = 45000;
const HARD_TIMEOUT_MS = 90000;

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
      <div className="load-card">
        <p className="eyebrow">Orbital</p>
        <h1>日轨</h1>
        <div className="load-orbit" aria-hidden="true">
          <i />
        </div>
        <p className="load-status">{label}</p>
        <div className="load-meter" aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="load-percent">{percent}%</p>
      </div>
    </div>
  );
}
