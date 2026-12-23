// Small store that lets the navigation hide while a run is recording.

import { create } from 'zustand';

interface RunState {
  status: string;
  setStatus: (status: string) => void;
}

export const useRunStore = create<RunState>((set) => ({
  status: 'idle',
  setStatus: (status) => set({ status }),
}));
