import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BODIES, BODY_BY_ID, formatSpeed, sliderToSpeed, speedToSlider } from "@/lib/solar/bodies";
import { CRAFTS, CRAFT_BY_ID, CRAFT_GROUPS, GROUP_BY_ID } from "@/lib/solar/satellites";
import { INTERIORS } from "@/lib/solar/interiors";
import {
  SIRIUS_B_A_AU,
  SIRIUS_DISTANCE_LY,
  SIRIUS_DISTANCE_PULLED_IN,
  SIRIUS_ECCENTRICITY,
  SIRIUS_MASS_A,
  SIRIUS_MASS_B,
  SIRIUS_PERIOD_YEARS,
  SIRIUS_PLACED_DISTANCE_AU,
  SIRIUS_RELATIVE_A_AU,
  SIRIUS_SOURCE,
  SIRIUS_SYSTEM_ID,
  SIRIUS_TRUE_DISTANCE_AU,
} from "@/lib/solar/sirius";
import { useSolar } from "@/lib/solar/store";

function MusicToggle() {
  const audio = useRef<HTMLAudioElement>(null);
  const want = useRef(true);
  const [on, setOn] = useState(true);

  useEffect(() => {
    if (window.localStorage.getItem("rigui-music") === "0") {
      want.current = false;
      setOn(false);
    }
    const el = audio.current;
    if (!el) return;
    el.volume = 0.3;
    el.loop = true;
    const play = (event?: Event) => {
      if (!want.current) return;
      const target = event?.target;
      if (target instanceof Element && target.closest("button")?.textContent?.includes("音乐")) return;
      void el.play().catch(() => {});
    };
    window.addEventListener("pointerdown", play);
    window.addEventListener("keydown", play);
    const onVis = () => {
      if (document.visibilityState === "visible") play();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", play);
      window.removeEventListener("keydown", play);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (want.current) {
      want.current = false;
      el.pause();
      setOn(false);
      window.localStorage.setItem("rigui-music", "0");
      return;
    }
    want.current = true;
    setOn(true);
    window.localStorage.setItem("rigui-music", "1");
    void el.play().catch(() => {});
  };

  return (
    <>
      <audio ref={audio} preload="auto" loop>
        <source src="/__cursor/assets/audio/observatory.ogg" type="audio/ogg" />
        <source src="/__cursor/assets/audio/observatory.mp3" type="audio/mpeg" />
      </audio>
      <button type="button" aria-pressed={on} onClick={toggle}>
        音乐
      </button>
    </>
  );
}

function StructureChip({ id, label, swatch, selected }: { id: string; label: string; swatch: string; selected: boolean }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={selected ? "chip is-on" : "chip"}
      onClick={() => useSolar.getState().select(id)}
    >
      <i style={{ background: swatch }} aria-hidden="true" />
      {label}
    </button>
  );
}

function RegionCard({
  id,
  kind,
  title,
  en,
  blurb,
  stats,
  following,
}: {
  id: string;
  kind: string;
  title: string;
  en: string;
  blurb: string;
  stats: [string, string][];
  following: boolean;
}) {
  return (
    <div className="dossier">
      <div className="dossier-head">
        <div>
          <p className="kind">{kind}</p>
          <h2>
            {title}
            <small>{en}</small>
          </h2>
        </div>
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            const state = useSolar.getState();
            if (state.following) state.releaseCamera();
            else state.select(id);
          }}
        >
          {following ? "松开镜头" : "跟随镜头"}
        </button>
      </div>
      <p className="blurb">{blurb}</p>
      <dl className="stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function FleetChips({ selectedId }: { selectedId: string | null }) {
  const items = [
    ...CRAFTS.filter((craft) => !craft.group).map((craft) => ({ id: craft.id, name: craft.name, swatch: craft.swatch })),
    ...CRAFT_GROUPS.map((group) => ({ id: group.id, name: group.name, swatch: group.swatch })),
  ];
  return (
    <div className="rail is-scroll" aria-label="地球卫星">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={selectedId === item.id ? "chip is-on" : "chip"}
          onClick={() => useSolar.getState().select(item.id)}
        >
          <i style={{ background: item.swatch }} aria-hidden="true" />
          {item.name}
        </button>
      ))}
    </div>
  );
}

function FleetCard() {
  return (
    <div className="dossier">
      <div className="dossier-head">
        <div>
          <p className="kind">专题</p>
          <h2>
            地球卫星
            <small>Earth orbit</small>
          </h2>
        </div>
      </div>
      <p className="blurb">
        2026 年 12 月，地球轨道上持续有人的空间站只有两座：国际空间站和中国天宫。导航星座按真实轨道面各画一颗。韦伯望远镜不绕地球，在日地第二拉格朗日点的晕轨道上。星链这类巨型星座没有逐颗放。
      </p>
      <ol className="layers">
        <li>
          <i style={{ background: "#d7dde6" }} />
          <b>近地</b>
          <span>空间站、哈勃、陆地卫星、哨兵、高分和风云三号。高度大约 400 到 800 公里。</span>
        </li>
        <li>
          <i style={{ background: "#9eb6d8" }} />
          <b>中圆</b>
          <span>GPS、北斗、伽利略、格洛纳斯。高度大约 1.9 万到 2.3 万公里。</span>
        </li>
        <li>
          <i style={{ background: "#f0d48a" }} />
          <b>静止</b>
          <span>风云四号 A 和 GOES-16。高度 3.58 万公里，跟着地球一起转。</span>
        </li>
      </ol>
      <p className="note">静止轨道收在月球内侧，避免轨道穿进月球。韦伯在月球之外、地球背向太阳的一侧。点名字会把镜头拉近，可以直接看外形。</p>
      <FleetChips selectedId={useSolar((s) => s.selectedId)} />
    </div>
  );
}

function CraftCard({
  id,
  kind,
  name,
  en,
  operator,
  blurb,
  stats,
  following,
}: {
  id: string;
  kind: string;
  name: string;
  en: string;
  operator: string;
  blurb: string;
  stats: { label: string; value: string }[];
  swatch: string;
  following: boolean;
}) {
  const selectedId = useSolar((s) => s.selectedId);
  return (
    <div className="dossier">
      <div className="dossier-head">
        <div>
          <p className="kind">{kind}</p>
          <h2>
            {name}
            <small>{en}</small>
          </h2>
        </div>
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            const state = useSolar.getState();
            if (state.following) state.releaseCamera();
            else state.select(id);
          }}
        >
          {following ? "松开镜头" : "跟随镜头"}
        </button>
      </div>
      <p className="blurb">{blurb}</p>
      <dl className="stats">
        <div>
          <dt>运营</dt>
          <dd>{operator}</dd>
        </div>
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
      <FleetChips selectedId={selectedId} />
    </div>
  );
}

function DetailPanel() {
  const showInterior = useSolar((s) => s.showInterior);
  const selectedId = useSolar((s) => s.selectedId);
  const topic = useSolar((s) => s.topic);
  const following = useSolar((s) => s.following);
  const region = selectedId === "belt" || selectedId === "kuiper" || selectedId === "oort" || selectedId === SIRIUS_SYSTEM_ID ? selectedId : null;
  const craft = selectedId ? CRAFT_BY_ID[selectedId] : undefined;
  const craftGroup = selectedId ? GROUP_BY_ID[selectedId] : undefined;
  const selected = selectedId && !region && !craft && !craftGroup ? BODY_BY_ID[selectedId] : null;

  if (topic === "fleet" && !craft && !craftGroup) return <FleetCard />;
  if (craft || craftGroup) {
    return (
      <CraftCard
        id={craft?.id ?? craftGroup!.id}
        kind={craft?.kind ?? "导航卫星"}
        name={craft?.name ?? craftGroup!.name}
        en={craft?.en ?? craftGroup!.en}
        operator={craft?.operator ?? craftGroup!.operator}
        blurb={craft?.blurb ?? craftGroup!.blurb}
        stats={craft?.stats ?? craftGroup!.stats}
        swatch={craft?.swatch ?? craftGroup!.swatch}
        following={following}
      />
    );
  }
  if (topic === "watch" && selected?.kind !== "近地天体") {
    return (
      <div className="dossier">
        <div className="dossier-head">
          <div>
            <p className="kind">专题</p>
            <h2>近地天体监测网络</h2>
          </div>
        </div>
        <p className="blurb">
          近日点小于 1.3 天文单位的小行星和彗星。2026 年 11 月已知大约 4.3 万颗小行星、125 颗彗星。绝大多数不会撞地球。
        </p>
        <ol className="layers">
          <li>
            <i style={{ background: "#e2b15a" }} />
            <b>巡天</b>
            <span>泛星计划、卡特林那、阿特拉斯，以及盱眙近地天体望远镜。发现后报到小行星中心。</span>
          </li>
          <li>
            <i style={{ background: "#c5ced4" }} />
            <b>评估</b>
            <span>NASA 哨兵系统和欧空局协调中心计算撞击概率。风险表上有两千余颗，几乎都是都灵 0 级。</span>
          </li>
          <li>
            <i style={{ background: "#8eb6d8" }} />
            <b>空间</b>
            <span>广域红外巡天的近地任务已在 2024 年结束。近地天体巡天者仍在地面测试，最早 2027 年 9 月发射，放在日地第一拉格朗日点，用红外找从太阳方向来的目标。</span>
          </li>
        </ol>
        <p className="note">戈德斯通雷达只在飞得很近时测距，不是全天监视。下面是被重点跟踪的几颗，点名字看轨道。模型已放大。</p>
        <div className="rail is-scroll" aria-label="近地天体">
          {BODIES.filter((body) => body.kind === "近地天体").map((body) => (
            <button
              key={body.id}
              type="button"
              className={selectedId === body.id ? "chip is-on" : "chip"}
              onClick={() => useSolar.getState().select(body.id)}
            >
              <i style={{ background: body.swatch }} aria-hidden="true" />
              {body.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (region === "belt") {
    return (
      <div className="dossier">
        <div className="dossier-head">
          <div>
            <p className="kind">主带</p>
            <h2>
              小行星带
              <small>Main belt</small>
            </h2>
          </div>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              const state = useSolar.getState();
              if (state.following) state.releaseCamera();
              else state.select("belt");
            }}
          >
            {following ? "松开镜头" : "跟随镜头"}
          </button>
        </div>
        <p className="blurb">火星和木星之间的稀疏石环。碳质石最多、颜色很暗，石质偏内侧，金属很少。木星清出了几道柯克伍德空隙。谷神星已单独标出。</p>
        <dl className="stats">
          <div>
            <dt>范围</dt>
            <dd>2.1–3.3 AU</dd>
          </div>
          <div>
            <dt>数量</dt>
            <dd>1 km 以上约百万</dd>
          </div>
          <div>
            <dt>成分</dt>
            <dd>碳质、石质、金属</dd>
          </div>
          <div>
            <dt>倾角</dt>
            <dd>大多 10° 以内</dd>
          </div>
        </dl>
      </div>
    );
  }
  if (region === "kuiper") {
    return (
      <RegionCard
        id="kuiper"
        kind="海王星外"
        title="柯伊伯带"
        en="Kuiper belt"
        following={following}
        blurb="海王星外面的冰质小天体，不是小行星带的外圈。经典带主要在 42 到 48 天文单位：冷带很扁、偏红，热带更厚、颜色更杂。39.4 天文单位是冥族，和海王星 3:2 共振；47.7 是 2:1。再往外数量突然变少，叫柯伊伯悬崖。散射盘的近日点贴着海王星，远日点可以到一百多天文单位。"
        stats={[
          ["范围", "30–50 AU"],
          ["悬崖", "约 50 AU"],
          ["大天体", "大于 100 km 约十万颗"],
          ["画面", "按轨道抽样，石头已放大"],
        ]}
      />
    );
  }
  if (region === "sirius") {
    const placedLy = (SIRIUS_PLACED_DISTANCE_AU / SIRIUS_TRUE_DISTANCE_AU) * SIRIUS_DISTANCE_LY;
    return (
      <RegionCard
        id="sirius"
        kind="双星"
        title="天狼星系"
        en="Sirius"
        following={following}
        blurb={`天狼星 A 和白矮星天狼星 B 绕共同质心做相互椭圆运动，两颗星都不固定。周期、偏心率、半长轴、倾角和质量取 ${SIRIUS_SOURCE}。${
          SIRIUS_DISTANCE_PULLED_IN
            ? `真实距离约 ${SIRIUS_DISTANCE_LY.toFixed(2)} 光年；画面把质心放在约 ${placedLy.toFixed(2)} 光年处，否则按现有比例尺会远到镜头难用、近景发颤。`
            : `质心按真实距离约 ${SIRIUS_DISTANCE_LY.toFixed(2)} 光年放置。`
        }天狼星 B 的半径按真实比例几乎看不见，画面里放大了。`}
        stats={[
          ["周期", `${SIRIUS_PERIOD_YEARS.toFixed(2)} 年`],
          ["偏心率", SIRIUS_ECCENTRICITY.toFixed(3)],
          ["相对半长轴", `${SIRIUS_RELATIVE_A_AU.toFixed(2)} AU`],
          ["质量", `${SIRIUS_MASS_A.toFixed(3)} + ${SIRIUS_MASS_B.toFixed(3)} M☉`],
          ["B 绕质心", `${SIRIUS_B_A_AU.toFixed(2)} AU`],
        ]}
      />
    );
  }
  if (region === "oort") {
    return (
      <RegionCard
        id="oort"
        kind="彗星库"
        title="奥尔特云"
        en="Oort cloud"
        following={following}
        blurb="长周期彗星的来源，不是黄道面上的圆环。外奥尔特云大约从 2 万到 10 万天文单位，被银河潮汐搅到各个方向，近乎球形，把整个行星系统包在里面。内奥尔特云，也叫希尔斯云，大约 2 千到 2 万天文单位，更密，倾角还没完全打散，所以更扁。最内侧的分离天体表面是暗砖红，来自被辐射过的有机物，本身不发光，也只有几公里到几百公里。彗星核大多是很暗的灰褐色。画面按密度抽样，点的大小不代表真实直径。"
        stats={[
          ["内云", "2,000–20,000 AU"],
          ["外云", "20,000–100,000 AU"],
          ["数量", "大于 1 km 约一万亿颗，能差十倍"],
          ["边界", "约 10 万 AU"],
        ]}
      />
    );
  }
  if (!selected) return null;
  return (
    <div className="dossier">
      <div className="dossier-head">
        <div>
          <p className="kind">{selected.kind}</p>
          <h2>
            {selected.name}
            <small>{selected.en}</small>
          </h2>
        </div>
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            const state = useSolar.getState();
            if (state.following) state.releaseCamera();
            else state.select(selected.id);
          }}
        >
          {following ? "松开镜头" : "跟随镜头"}
        </button>
      </div>
      {showInterior ? (
        <>
          <ol className="layers">
            {INTERIORS[selected.id].map((layer) => (
              <li key={layer.name}>
                <i style={{ background: layer.color }} />
                <b>{layer.name}</b>
                <span>{layer.detail}</span>
              </li>
            ))}
          </ol>
          <p className="note">由外向内。薄层已加厚，便于看清，不是真实比例。</p>
        </>
      ) : (
        <>
          <p className="blurb">{selected.blurb}</p>
          <dl className="stats">
            {selected.stats.map((stat) => (
              <div key={stat.label}>
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
          {topic === "watch" && selected.kind === "近地天体" ? (
            <div className="rail is-scroll" aria-label="近地天体">
              {BODIES.filter((body) => body.kind === "近地天体").map((body) => (
                <button
                  key={body.id}
                  type="button"
                  className={selectedId === body.id ? "chip is-on" : "chip"}
                  onClick={() => useSolar.getState().select(body.id)}
                >
                  <i style={{ background: body.swatch }} aria-hidden="true" />
                  {body.name}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

const PICKER_GROUPS: { title: string; match: (kind: string, id: string) => boolean }[] = [
  { title: "行星与卫星", match: (kind, id) => id === "sun" || kind === "类地行星" || kind === "气态巨行星" || kind === "冰巨行星" || kind === "天然卫星" },
  { title: "矮行星与小天体", match: (kind) => kind === "矮行星" || kind === "小行星" || kind === "分离天体" || kind === "彗星" },
  { title: "近地天体", match: (kind) => kind === "近地天体" },
  { title: "邻近恒星", match: (kind, id) => id.startsWith("alpha-cen") || id.startsWith("proxima") || id.startsWith("sirius") || kind === "系外行星" || kind === "主序星" || kind === "白矮星" },
];

function BodyPicker({ selectedId, region }: { selectedId: string | null; region: string | null }) {
  const rail = useRef<HTMLDivElement>(null);
  const [catalog, setCatalog] = useState(false);
  const drag = useRef({ active: false, moved: false, x: 0, left: 0 });

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;
      event.preventDefault();
      el.scrollLeft += delta;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const chips = BODIES.flatMap((body) => {
    const chip = (
      <button
        key={body.id}
        type="button"
        role="option"
        aria-selected={selectedId === body.id}
        className={selectedId === body.id ? "chip is-on" : "chip"}
        onClick={() => useSolar.getState().select(body.id)}
      >
        <i style={{ background: body.swatch }} aria-hidden="true" />
        {body.name}
      </button>
    );
    if (body.id === "psyche") {
      return [chip, <StructureChip key="belt" id="belt" label="小行星带" swatch="#8d8474" selected={region === "belt"} />];
    }
    if (body.id === "eris") {
      return [chip, <StructureChip key="kuiper" id="kuiper" label="柯伊伯带" swatch="#a85a48" selected={region === "kuiper"} />];
    }
    if (body.id === "sedna") {
      return [chip, <StructureChip key="oort" id="oort" label="奥尔特云" swatch="#b7b1a8" selected={region === "oort"} />];
    }
    if (body.id === "sirius-b") {
      return [chip, <StructureChip key="sirius" id="sirius" label="天狼星系" swatch="#dce7ff" selected={region === "sirius"} />];
    }
    return [chip];
  });

  const crafts = [
    ...CRAFTS.filter((craft) => !craft.group).map((craft) => ({ id: craft.id, name: craft.name, swatch: craft.swatch })),
    ...CRAFT_GROUPS.map((group) => ({ id: group.id, name: group.name, swatch: group.swatch })),
  ];

  return (
    <div className="body-picker">
      <div className="body-picker-bar">
        <button type="button" className={catalog ? "chip is-on" : "chip"} aria-expanded={catalog} onClick={() => setCatalog((open) => !open)}>
          全部天体
        </button>
      </div>
      <div className="rail-fade">
        <div
          ref={rail}
          className="rail is-scroll"
          role="listbox"
          aria-label="天体"
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            const el = rail.current;
            if (!el) return;
            drag.current = { active: true, moved: false, x: event.clientX, left: el.scrollLeft };
          }}
          onPointerMove={(event) => {
            const el = rail.current;
            const state = drag.current;
            if (!el || !state.active) return;
            const dx = event.clientX - state.x;
            if (Math.abs(dx) > 6) state.moved = true;
            if (state.moved) el.scrollLeft = state.left - dx;
          }}
          onPointerUp={() => {
            drag.current.active = false;
          }}
          onPointerCancel={() => {
            drag.current.active = false;
          }}
          onClickCapture={(event) => {
            if (!drag.current.moved) return;
            event.preventDefault();
            event.stopPropagation();
            drag.current.moved = false;
          }}
        >
          {chips}
        </div>
      </div>
      {catalog ? (
        <div className="body-catalog" role="listbox" aria-label="全部天体">
          {PICKER_GROUPS.map((group) => {
            const bodies = BODIES.filter((body) => group.match(body.kind, body.id));
            if (!bodies.length) return null;
            return (
              <section key={group.title}>
                <h3>{group.title}</h3>
                <div className="body-catalog-grid">
                  {bodies.map((body) => (
                    <button
                      key={body.id}
                      type="button"
                      role="option"
                      aria-selected={selectedId === body.id}
                      className={selectedId === body.id ? "chip is-on" : "chip"}
                      onClick={() => {
                        useSolar.getState().select(body.id);
                        setCatalog(false);
                      }}
                    >
                      <i style={{ background: body.swatch }} aria-hidden="true" />
                      {body.name}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          <section>
            <h3>地球卫星</h3>
            <div className="body-catalog-grid">
              {crafts.map((craft) => (
                <button
                  key={craft.id}
                  type="button"
                  role="option"
                  aria-selected={selectedId === craft.id}
                  className={selectedId === craft.id ? "chip is-on" : "chip"}
                  onClick={() => {
                    useSolar.getState().select(craft.id);
                    setCatalog(false);
                  }}
                >
                  <i style={{ background: craft.swatch }} aria-hidden="true" />
                  {craft.name}
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export function Hud() {
  const paused = useSolar((s) => s.paused);
  const speed = useSolar((s) => s.speed);
  const showLabels = useSolar((s) => s.showLabels);
  const showTrails = useSolar((s) => s.showTrails);
  const showOrbits = useSolar((s) => s.showOrbits);
  const showInterior = useSolar((s) => s.showInterior);
  const raytrace = useSolar((s) => s.raytrace);
  const selectedId = useSolar((s) => s.selectedId);
  const topic = useSolar((s) => s.topic);
  const viewMode = useSolar((s) => s.viewMode);
  const dateLabel = useSolar((s) => s.dateLabel);
  const region = selectedId === "belt" || selectedId === "kuiper" || selectedId === "oort" || selectedId === SIRIUS_SYSTEM_ID ? selectedId : null;
  const hasDetail = Boolean(topic || selectedId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLButtonElement) return;
      if (event.code === "Space") {
        event.preventDefault();
        useSolar.getState().togglePaused();
      } else if (event.code === "Escape") {
        useSolar.getState().overview();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const chip = document.querySelector<HTMLElement>(".dock .rail[aria-label='天体'] .chip.is-on");
    chip?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  return (
    <div className="overlay">
      <header className="topbar">
        <div className="brand">
          <p className="eyebrow">Orbital</p>
          <h1>日轨</h1>
        </div>
        <div className="clock">
          <span>模拟历</span>
          <strong>{dateLabel}</strong>
          {paused ? <em>已暂停</em> : null}
        </div>
      </header>

      {hasDetail ? (
        <aside className="detail-float" aria-live="polite">
          <DetailPanel />
        </aside>
      ) : null}

      <section className="dock" aria-label="观测控制">
        {hasDetail ? null : <p className="prompt">点选行星，或从下面的名单聚焦。镜头会平滑跟上去。</p>}

        <div className="rail" aria-label="视野">
          <button
            type="button"
            className={viewMode === "inner" && !selectedId ? "chip is-on" : "chip"}
            aria-pressed={viewMode === "inner" && !selectedId}
            onClick={() => useSolar.getState().setViewMode("inner")}
          >
            内太阳系
          </button>
          <button
            type="button"
            className={viewMode === "panorama" && !selectedId ? "chip is-on" : "chip"}
            aria-pressed={viewMode === "panorama" && !selectedId}
            onClick={() => useSolar.getState().setViewMode("panorama")}
          >
            全景
          </button>
        </div>

        <div className="rail" aria-label="专题">
          <button
            type="button"
            className={topic === "watch" ? "chip is-on" : "chip"}
            onClick={() => useSolar.getState().setTopic(topic === "watch" ? null : "watch")}
          >
            近地监测
          </button>
          <button
            type="button"
            className={topic === "fleet" ? "chip is-on" : "chip"}
            onClick={() => useSolar.getState().setTopic(topic === "fleet" ? null : "fleet")}
          >
            地球卫星
          </button>
        </div>

        <BodyPicker selectedId={selectedId} region={region} />

        <div className="controls">
          <button type="button" className="primary" onClick={() => useSolar.getState().togglePaused()}>
            <span className="icon-swap" aria-hidden="true">
              <Pause className={paused ? "off" : "on"} />
              <Play className={paused ? "on" : "off"} />
            </span>
            {paused ? "继续" : "暂停"}
          </button>
          <label className="speed">
            <span>速度</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={speedToSlider(speed)}
              suppressHydrationWarning
              onChange={(event) => useSolar.getState().setSpeed(sliderToSpeed(Number(event.target.value)))}
            />
            <b>{formatSpeed(speed)}</b>
          </label>
        </div>

        <div className="toggles">
          <button type="button" aria-pressed={showLabels} onClick={() => useSolar.getState().toggleLabels()}>
            名称
          </button>
          <button type="button" aria-pressed={showTrails} onClick={() => useSolar.getState().toggleTrails()}>
            轨迹
          </button>
          <button type="button" aria-pressed={showOrbits} onClick={() => useSolar.getState().toggleOrbits()}>
            轨道
          </button>
          <button type="button" aria-pressed={showInterior} onClick={() => useSolar.getState().toggleInterior()}>
            内部
          </button>
          <button type="button" aria-pressed={raytrace} onClick={() => useSolar.getState().toggleRaytrace()}>
            光追
          </button>
          <button type="button" onClick={() => useSolar.getState().overview()}>
            总览
          </button>
          <MusicToggle />
        </div>
        <p className="note">
          {raytrace
            ? "光追开启。太阳、行星、卫星和土星环用光线求交重画；轨道、轨迹、小行星带、柯伊伯带和奥尔特云叠在这幅画面上。"
            : "行星轨道按真实距离比例，星体仍放大。月球轨道单独放大。柯伊伯带在海王星外，冷带、热带、共振和散射盘分开。奥尔特云外缘约 10 万天文单位。半人马座 α AB 真实距离 4.344 光年，比邻星 4.2465 光年；画面按 1 光年 = 40,000 天文单位放在奥尔特云外侧，中间留出空旷带。双星和比邻星 d、b、c 的轨道仍按与太阳系相同的真实 AU 比例。"}
        </p>
        <p className="credit">行星表面：Solar System Scope，CC BY 4.0。谷神星与灶神星：NASA / Dawn。冥王星、卡戎、妊神星、鸟神星、阚神星、赛德娜没有贴探测照片，表面按光谱和已知大区绘制。半人马座 α A、B 和比邻星没有单独的全球照片，光球沿用太阳米粒组织再按光谱型着色；比邻星行星按已知质量和日照格局绘制。贝努：奥西里斯，CC BY 3.0。龙宫：JAXA，CC BY 4.0。爱神星：尼尔号，CC BY 3.0。迪迪莫斯：NASA / 达特。阿波菲斯形状来自雷达。</p>
        <p className="hint fine-only">拖拽旋转 · 滚轮缩放 · 空格暂停</p>
        <p className="hint coarse-only">拖拽旋转 · 双指缩放</p>
      </section>
    </div>
  );
}
