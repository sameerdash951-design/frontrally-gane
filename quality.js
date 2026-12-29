/* quality.js: the four graphics presets. Nothing changes them during play except the player
   (or the "Auto resolution" switch, which is off unless the player turns it on). */
export const PRESETS = {
  Low:    { ratio: 1,    shadow: 0,    reach: 22, aniso: 2,  particles: 0.35, weather: 0.25 },
  Medium: { ratio: 1.25, shadow: 1024, reach: 22, aniso: 4,  particles: 0.65, weather: 0.55 },
  High:   { ratio: 1.5,  shadow: 2048, reach: 26, aniso: 8,  particles: 1,    weather: 1 },
  Ultra:  { ratio: 2.25, shadow: 4096, reach: 30, aniso: 16, particles: 1.4,  weather: 1.3 }
};
export const quality = { ...PRESETS.High };
