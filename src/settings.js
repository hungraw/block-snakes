// Grown-up settings and progress, kept on this device only.
const KEY = 'block-snakes-v1';
const defaults = {
  sound: true, voice: true, music: false, speed: 'gentle', capitals: false, hands: true,
  progress: {}, // stopId -> stars (1-3)
};

const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
export const settings = { ...defaults, ...saved, progress: { ...(saved.progress || {}) } };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };
