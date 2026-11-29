/**
 * Procedural Web Audio synthesizer for realistic football match audio
 * (kick thumps, referee whistle, goalpost clang, dynamic crowd roar, reward chime).
 */
export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let crowdGain = null;
  let crowdFilter = null;

  const ensureCtx = () => {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      setupCrowdBed();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  const setupCrowdBed = () => {
    if (!ctx) return;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 3.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 550;
    crowdFilter.Q.value = 0.7;

    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.045;

    noise.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    noise.start();
  };

  const setCrowdExcitement = (level) => {
    if (!ctx || !crowdGain || muted) return;
    const t = ctx.currentTime;
    const targetGain = 0.04 + Math.min(1, level) * 0.22;
    const targetFreq = 500 + Math.min(1, level) * 900;
    crowdGain.gain.setTargetAtTime(targetGain, t, 0.25);
    crowdFilter.frequency.setTargetAtTime(targetFreq, t, 0.25);
  };

  const playKick = (power = 0.7) => {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + power * 55, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);

    gain.gain.setValueAtTime(0.28 * (0.4 + power * 0.6), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  };

  const playWhistle = (long = false) => {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const dur = long ? 0.55 : 0.24;

    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const gain = c.createGain();

    osc1.frequency.value = 2850;
    osc2.frequency.value = 2940;
    lfo.frequency.value = 34; // referee pea trill
    lfoGain.gain.value = 75;

    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.025);
    gain.gain.setValueAtTime(0.09, t + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(c.destination);

    osc1.start(t);
    osc2.start(t);
    lfo.start(t);
    osc1.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
    lfo.stop(t + dur + 0.02);
  };

  const playPostClang = () => {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    for (const freq of [420, 695, 1180]) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    }
  };

  const playGoalRoar = () => {
    const c = ensureCtx();
    if (!c) return;
    setCrowdExcitement(1.0);
    setTimeout(() => setCrowdExcitement(0.2), 2800);
  };

  const playCoinChime = () => {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    [880, 1175].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.09, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.22);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.24);
    });
  };

  const toggleMute = () => {
    muted = !muted;
    if (crowdGain && ctx) {
      crowdGain.gain.setTargetAtTime(muted ? 0 : 0.045, ctx.currentTime, 0.1);
    }
    return muted;
  };

  return {
    unlock: ensureCtx,
    playKick,
    playWhistle,
    playPostClang,
    playGoalRoar,
    playCoinChime,
    setCrowdExcitement,
    toggleMute,
    isMuted: () => muted,
  };
}
