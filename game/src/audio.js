// Sound, made from oscillators and filtered noise at the moment it is needed:
// no audio files, nothing to download, and every cue is this island's own.
// The context is only created once the browser has had a gesture, so the title
// screen stays silent until the player steps in.

export function createAudio() {
  let ctx = null;
  let master = null;

  function ready() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.45;
    master.connect(ctx.destination);
    return ctx;
  }

  function blip({ freq = 440, slide = 0, dur = 0.12, type = 'sine', gain = 0.16, delay = 0 }) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /** A rush of wind with a rising band, for the second the world turns over. */
  function whoosh(dur = 1.0) {
    const c = ready();
    if (!c) return;
    const frames = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, frames, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) {
      const fade = 1 - i / frames;
      data[i] = (Math.random() * 2 - 1) * fade * fade;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(280, c.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2200, c.currentTime + dur * 0.8);
    const amp = c.createGain();
    amp.gain.value = 0.3;
    src.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    src.start();
  }

  return {
    resume() {
      ready();
    },

    /** One beep per second for the last three before the turn, rising on the last. */
    warn(seconds = 3) {
      blip({ freq: seconds > 1 ? 620 : 900, dur: 0.1, type: 'square', gain: 0.1 });
    },

    flip() {
      whoosh();
      blip({ freq: 190, slide: -120, dur: 0.75, type: 'sawtooth', gain: 0.09 });
    },

    shard() {
      blip({ freq: 920, dur: 0.1, type: 'triangle', gain: 0.15 });
      blip({ freq: 1380, dur: 0.16, type: 'triangle', gain: 0.11, delay: 0.08 });
      blip({ freq: 1840, dur: 0.24, type: 'sine', gain: 0.08, delay: 0.16 });
    },

    hurt() {
      blip({ freq: 240, slide: -160, dur: 0.32, type: 'sawtooth', gain: 0.15 });
      blip({ freq: 90, dur: 0.26, type: 'sine', gain: 0.12, delay: 0.02 });
    },

    lose() {
      [220, 175, 130].forEach((freq, i) => {
        blip({ freq, dur: 0.5, type: 'sine', gain: 0.13, delay: i * 0.16 });
      });
    },

    win() {
      [523, 659, 784, 1046].forEach((freq, i) => {
        blip({ freq, dur: 0.32, type: 'triangle', gain: 0.11, delay: i * 0.1 });
      });
    }
  };
}
