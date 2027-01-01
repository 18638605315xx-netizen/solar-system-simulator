import { create } from "zustand";

type SolarState = {
  paused: boolean;
  speed: number;
  showLabels: boolean;
  showTrails: boolean;
  showOrbits: boolean;
  showInterior: boolean;
  raytrace: boolean;
  selectedId: string | null;
  topic: "watch" | "fleet" | null;
  following: boolean;
  overviewToken: number;
  viewMode: "panorama" | "inner";
  dateLabel: string;
  togglePaused: () => void;
  setSpeed: (speed: number) => void;
  toggleLabels: () => void;
  toggleTrails: () => void;
  toggleOrbits: () => void;
  toggleInterior: () => void;
  toggleRaytrace: () => void;
  select: (id: string) => void;
  setTopic: (topic: "watch" | "fleet" | null) => void;
  releaseCamera: () => void;
  overview: () => void;
  setViewMode: (viewMode: "panorama" | "inner") => void;
};

export const useSolar = create<SolarState>((set) => ({
  paused: false,
  speed: 1,
  showLabels: true,
  showTrails: true,
  showOrbits: true,
  showInterior: false,
  raytrace: false,
  selectedId: null,
  topic: null,
  following: false,
  overviewToken: 0,
  viewMode: "panorama",
  dateLabel: "2026.12.22",
  togglePaused: () => set((state) => ({ paused: !state.paused })),
  setSpeed: (speed) => set({ speed }),
  toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
  toggleTrails: () => set((state) => ({ showTrails: !state.showTrails })),
  toggleOrbits: () => set((state) => ({ showOrbits: !state.showOrbits })),
  toggleInterior: () =>
    set((state) => {
      const showInterior = !state.showInterior;
      if (!showInterior) return { showInterior };
      if (!state.selectedId) return { showInterior, raytrace: false, selectedId: "earth", following: true };
      return { showInterior, raytrace: false, following: true };
    }),
  toggleRaytrace: () => set((state) => ({ raytrace: !state.raytrace, showInterior: state.raytrace ? state.showInterior : false })),
  select: (id) => set({ selectedId: id, following: true, topic: null }),
  setTopic: (topic) =>
    set(
      topic === "watch"
        ? { topic, showOrbits: true }
        : topic === "fleet"
          ? { topic, showOrbits: true, selectedId: "earth", following: true }
          : { topic },
    ),
  releaseCamera: () => set({ following: false }),
  overview: () =>
    set((state) => ({
      following: false,
      selectedId: null,
      topic: null,
      showInterior: false,
      raytrace: false,
      viewMode: "panorama",
      overviewToken: state.overviewToken + 1,
    })),
  setViewMode: (viewMode) =>
    set((state) => ({
      viewMode,
      following: false,
      selectedId: null,
      topic: null,
      showInterior: false,
      overviewToken: state.overviewToken + 1,
    })),
}));
