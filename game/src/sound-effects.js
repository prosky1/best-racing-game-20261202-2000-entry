export function createAudio() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let started = false;

  function ensure() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  }

  function startEngine() {
    if (started) return;
    const c = ensure();
    if (!c) return;
    engineOsc = c.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 90;
    engineFilter = c.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 600;
    engineGain = c.createGain();
    engineGain.gain.value = 0.0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(c.destination);
    engineOsc.start();
    started = true;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
    startEngine();
  }

  function setEngine(speed, maxSpeed) {
    if (muted) {
      if (engineGain) engineGain.gain.setTargetAtTime(0, (ctx || {}).currentTime || 0, 0.05);
      return;
    }
    const c = ctx;
    if (!c || !engineGain) return;
    const t = c.currentTime;
    const norm = Math.min(1, Math.abs(speed) / (maxSpeed || 250));
    const freq = 80 + norm * 140;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    engineFilter.frequency.setTargetAtTime(400 + norm * 900, t, 0.06);
    engineGain.gain.setTargetAtTime(0.05 + norm * 0.08, t, 0.08);
  }

  function beep(freq, dur, type = 'square', gain = 0.12) {
    const c = ensure();
    if (!c || muted) return;
    resume();
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function countdownBeep(n) {
    if (n > 0) beep(440, 0.12);
    else beep(880, 0.3, 'triangle', 0.18);
  }

  function finishJingle() {
    if (muted) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.16), i * 150));
  }

  function setMuted(m) {
    muted = m;
    if (muted && engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  function isMuted() { return muted; }

  return { ensure, resume, setEngine, beep, countdownBeep, finishJingle, setMuted, isMuted };
}