/**
 * Alarm sound, made with the Web Audio API (no audio file).
 *
 * It plays the temporal-three evacuation signal (ISO 8201): three half-second
 * tones half a second apart, then a pause, repeating every four seconds. The
 * tone is a soft 520 Hz at low volume. It keeps real time at every simulation
 * speed, and stops when the run is paused, finished or left.
 */
import { loadSetting, saveSetting } from '../utils/storage.js';

const KEY = 'evacsim-sound';
const TONE_HZ = 520;
const VOLUME = 0.05;
const CYCLE = 4;             // s
const PULSES = [0, 1, 2];    // start of each tone within the cycle
const PULSE_LENGTH = 0.5;    // s
const FADE = 0.03;           // s, softens the start and end of each tone

let ctx = null, out = null;
let nextCycleAt = 0;
let playing = false;
let on = loadSetting(KEY, 'on') !== 'off';

/** Browsers only allow sound after a click or key press: call this from one. */
export function unlockAlarm() {
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctx) return;
  if (!ctx) ctx = new Ctx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export const isSoundOn = () => on;

export function toggleSound() {
  on = !on;
  saveSetting(KEY, on ? 'on' : 'off');
  if (!on) silence();
  return on;
}

/** Call every frame with whether the alarm should be sounding. */
export function updateAlarm(active) {
  if (!active || !on || !ctx || ctx.state !== 'running') { silence(); return; }
  if (!playing) {
    playing = true;
    out = ctx.createGain();
    out.gain.value = VOLUME;
    out.connect(ctx.destination);
    nextCycleAt = ctx.currentTime + 0.05;
  }
  if (nextCycleAt < ctx.currentTime) nextCycleAt = ctx.currentTime + 0.05; // tab was in the background
  if (nextCycleAt - ctx.currentTime < 0.3) {
    for (const p of PULSES) tone(nextCycleAt + p);
    nextCycleAt += CYCLE;
  }
}

function tone(at) {
  const osc = ctx.createOscillator(), env = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = TONE_HZ;
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(1, at + FADE);
  env.gain.setValueAtTime(1, at + PULSE_LENGTH - FADE);
  env.gain.linearRampToValueAtTime(0, at + PULSE_LENGTH);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + PULSE_LENGTH);
}

/** Fade out and drop any tones already scheduled. */
function silence() {
  if (!playing) return;
  playing = false;
  const old = out;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  setTimeout(() => old.disconnect(), 200);
}
