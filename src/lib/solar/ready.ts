import { create } from "zustand";

type SceneReadyState = {
  sceneReady: boolean;
  markSceneReady: () => void;
};

export const useSceneReady = create<SceneReadyState>((set) => ({
  sceneReady: false,
  markSceneReady: () => set({ sceneReady: true }),
}));
