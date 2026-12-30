import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { useSceneReady } from "@/lib/solar/ready";

const FADE_MS = 640;
const IDLE_TIMEOUT_MS = 45000;
const HARD_TIMEOUT_MS = 90000;
const LOADING_ROOT = "/__cursor/assets/loading";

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

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });
}

function GargantuaArc({ percent }: { percent: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plates = useRef<{
    track: HTMLImageElement;
    full: HTMLImageElement;
    arc: ImageData;
  } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadImage(`${LOADING_ROOT}/gargantua-track.webp`),
      loadImage(`${LOADING_ROOT}/gargantua.webp`),
      loadImage(`${LOADING_ROOT}/gargantua-arc.png`),
    ])
      .then(([track, full, arcImage]) => {
        if (cancelled) return;
        const scratch = document.createElement("canvas");
        scratch.width = arcImage.naturalWidth;
        scratch.height = arcImage.naturalHeight;
        const ctx = scratch.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(arcImage, 0, 0);
        plates.current = {
          track,
          full,
          arc: ctx.getImageData(0, 0, scratch.width, scratch.height),
        };
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const plate = plates.current;

    const paint = () => {
      const css = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const width = Math.max(1, Math.round(css.width * dpr));
      const height = Math.max(1, Math.round(css.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (!plate) {
        const cx = width / 2;
        const cy = height / 2;
        const radius = Math.min(width, height) * 0.105;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = "#05060a";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.08, 0, Math.PI * 2);
        ctx.strokeStyle = "rgb(232 196 122 / 55%)";
        ctx.lineWidth = Math.max(2, radius * 0.08);
        ctx.stroke();
        return;
      }
      const inset = Math.round(width * 0.035);
      const span = width - inset * 2;
      ctx.drawImage(plate.track, inset, inset, span, span);

      const progress = Math.max(0, Math.min(1, percent / 100));
      if (progress <= 0) return;
      if (progress >= 1) {
        ctx.drawImage(plate.full, inset, inset, span, span);
        return;
      }

      const mask = document.createElement("canvas");
      mask.width = plate.arc.width;
      mask.height = plate.arc.height;
      const maskCtx = mask.getContext("2d");
      if (!maskCtx) return;
      const filled = maskCtx.createImageData(plate.arc.width, plate.arc.height);
      const src = plate.arc.data;
      const dst = filled.data;
      for (let i = 0; i < src.length; i += 4) {
        const arc = src[i] / 255;
        const along = src[i + 1] / 255;
        const on = arc > 0.08 && along <= progress + 0.002;
        dst[i] = 255;
        dst[i + 1] = 255;
        dst[i + 2] = 255;
        dst[i + 3] = on ? Math.round(Math.min(1, arc * 1.15) * 255) : 0;
      }
      maskCtx.putImageData(filled, 0, 0);

      const lit = document.createElement("canvas");
      lit.width = width;
      lit.height = height;
      const litCtx = lit.getContext("2d");
      if (!litCtx) return;
      litCtx.imageSmoothingEnabled = true;
      litCtx.imageSmoothingQuality = "high";
      litCtx.drawImage(plate.full, inset, inset, span, span);
      litCtx.globalCompositeOperation = "destination-in";
      litCtx.drawImage(mask, inset, inset, span, span);
      ctx.drawImage(lit, 0, 0);
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [percent, ready]);

  return (
    <div className="load-hole" aria-hidden="true">
      <canvas ref={canvasRef} className="load-hole-canvas is-ready" />
    </div>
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
      <div className="load-card">
        <p className="eyebrow">Orbital</p>
        <h1>日轨</h1>
        <GargantuaArc percent={percent} />
        <p className="load-status">{label}</p>
        <p className="load-percent">{percent}%</p>
      </div>
    </div>
  );
}
