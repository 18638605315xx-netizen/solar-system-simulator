import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { useSceneReady } from "@/lib/solar/ready";

const FADE_MS = 640;
const IDLE_TIMEOUT_MS = 45000;
const HARD_TIMEOUT_MS = 90000;
const LOADING_ROOT = "/__cursor/assets/loading";
const ARC_WORK_CAP = 1024;
const ARC_THRESHOLD = 20;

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

type GargantuaPlates = {
  track: HTMLImageElement;
  full: HTMLImageElement;
  arc: HTMLImageElement;
};

type ArcWork = {
  size: number;
  arc: Uint8ClampedArray;
  buckets: number[][];
  mask: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  maskImage: ImageData;
  lit: HTMLCanvasElement;
  litCtx: CanvasRenderingContext2D;
  litSize: number;
  filledThrough: number;
};

function workSizeFor(displaySize: number) {
  return Math.max(1, Math.min(ARC_WORK_CAP, displaySize));
}

function buildArcWork(arcImage: HTMLImageElement, size: number): ArcWork | null {
  const scratch = document.createElement("canvas");
  scratch.width = size;
  scratch.height = size;
  const scratchCtx = scratch.getContext("2d", { willReadFrequently: true });
  if (!scratchCtx) return null;
  scratchCtx.imageSmoothingEnabled = true;
  scratchCtx.imageSmoothingQuality = "high";
  scratchCtx.drawImage(arcImage, 0, 0, size, size);
  const pixels = scratchCtx.getImageData(0, 0, size, size).data;
  const count = size * size;
  const arc = new Uint8ClampedArray(count);
  const buckets = Array.from({ length: 256 }, () => [] as number[]);
  for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
    const strength = pixels[i];
    arc[p] = strength;
    if (strength > ARC_THRESHOLD) buckets[pixels[i + 1]].push(p);
  }

  const mask = document.createElement("canvas");
  mask.width = size;
  mask.height = size;
  const maskCtx = mask.getContext("2d");
  if (!maskCtx) return null;
  const maskImage = maskCtx.createImageData(size, size);
  const lit = document.createElement("canvas");
  const litCtx = lit.getContext("2d");
  if (!litCtx) return null;
  return {
    size,
    arc,
    buckets,
    mask,
    maskCtx,
    maskImage,
    lit,
    litCtx,
    litSize: 0,
    filledThrough: -1,
  };
}

function revealArc(work: ArcWork, progress: number) {
  const cutoff = Math.round(Math.max(0, Math.min(1, progress)) * 255);
  const dst = work.maskImage.data;
  if (work.filledThrough < 0 || cutoff < work.filledThrough) {
    dst.fill(0);
    for (let fill = 0; fill <= cutoff; fill += 1) {
      for (const pixel of work.buckets[fill]) {
        const i = pixel * 4;
        dst[i] = 255;
        dst[i + 1] = 255;
        dst[i + 2] = 255;
        dst[i + 3] = Math.min(255, Math.round(work.arc[pixel] * 1.15));
      }
    }
  } else if (cutoff > work.filledThrough) {
    for (let fill = work.filledThrough + 1; fill <= cutoff; fill += 1) {
      for (const pixel of work.buckets[fill]) {
        const i = pixel * 4;
        dst[i] = 255;
        dst[i + 1] = 255;
        dst[i + 2] = 255;
        dst[i + 3] = Math.min(255, Math.round(work.arc[pixel] * 1.15));
      }
    }
  } else {
    return;
  }
  work.maskCtx.putImageData(work.maskImage, 0, 0);
  work.filledThrough = cutoff;
}

function GargantuaArc({ percent }: { percent: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plates = useRef<GargantuaPlates | null>(null);
  const work = useRef<ArcWork | null>(null);
  const percentRef = useRef(percent);
  const paintRef = useRef<() => void>(() => {});
  const [ready, setReady] = useState(false);
  percentRef.current = percent;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadImage(`${LOADING_ROOT}/gargantua-track.webp`),
      loadImage(`${LOADING_ROOT}/gargantua.webp`),
      loadImage(`${LOADING_ROOT}/gargantua-arc.png`),
    ])
      .then(([track, full, arc]) => {
        if (cancelled) return;
        plates.current = { track, full, arc };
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

      const plate = plates.current;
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

      const progress = Math.max(0, Math.min(1, percentRef.current / 100));
      if (progress <= 0) return;
      if (progress >= 1) {
        ctx.drawImage(plate.full, inset, inset, span, span);
        return;
      }

      const nextSize = workSizeFor(Math.max(width, height));
      if (!work.current || work.current.size !== nextSize) {
        work.current = buildArcWork(plate.arc, nextSize);
      }
      const buffers = work.current;
      if (!buffers) return;
      revealArc(buffers, progress);

      if (buffers.litSize !== width) {
        buffers.lit.width = width;
        buffers.lit.height = height;
        buffers.litSize = width;
      }
      const litCtx = buffers.litCtx;
      litCtx.setTransform(1, 0, 0, 1, 0, 0);
      litCtx.globalCompositeOperation = "source-over";
      litCtx.clearRect(0, 0, width, height);
      litCtx.imageSmoothingEnabled = true;
      litCtx.imageSmoothingQuality = "high";
      litCtx.drawImage(plate.full, inset, inset, span, span);
      litCtx.globalCompositeOperation = "destination-in";
      litCtx.drawImage(buffers.mask, inset, inset, span, span);
      ctx.drawImage(buffers.lit, 0, 0);
    };

    paintRef.current = paint;
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    paintRef.current();
  }, [percent]);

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
