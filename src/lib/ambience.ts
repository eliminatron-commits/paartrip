// Geräusche eines Films: Wellen und Wind als gefiltertes Rauschen, dazu kurze Klänge (Leine, Holz, Segel, Flügel, Glocke).
// Alles entsteht im AudioContext des Ton-Players (sound.ts); den verwirft iOS bei jedem App-Wechsel. Deshalb hält dieser
// Baustein nichts fest: Steht ein neuer Kontext bereit, baut er seine Klangkette darin von selbst neu auf.
import type { Cue, Loop } from '../film/film.ts';

export interface Ambience {
  /** Zielwert 0…1; die Lautstärke gleitet dorthin. Aus jedem Bild aufrufbar. */
  level(loop: Loop, value: number): void;
  play(cue: Cue): void;
  /** Ausblenden und alles abbauen. */
  stop(): void;
}

/** Spitzen-Gain, wenn `level` 1 ist. Leise: Das Lied und die Texte tragen den Film. */
const VOLUME = 0.8;
/** So lange braucht die Lautstärke, um einem neuen Wert zu folgen (Zeitkonstante in s). */
const GLIDE = 0.35;
const FADE_OUT = 0.6;
/** Kleinere Änderungen sind nicht zu hören und kosten nur Aufrufe. */
const STEP = 0.02;

interface Graph {
  ctx: BaseAudioContext;
  master: GainNode;
  noise: AudioBuffer;
  loops: Record<Loop, { gain: GainNode; value: number }>;
  running: AudioScheduledSourceNode[];
}

/** Rauschen mit festem Startwert: bei jedem Mal dasselbe. */
function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 77;
  for (let i = 0; i < data.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = seed / 2147483648;
  }
  return buffer;
}

function build(ctx: BaseAudioContext): Graph {
  const master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  const noise = noiseBuffer(ctx, 5);
  const running: AudioScheduledSourceNode[] = [];
  const source = (rate: number, offset: number): AudioBufferSourceNode => {
    const node = ctx.createBufferSource();
    node.buffer = noise;
    node.loop = true;
    node.playbackRate.value = rate;
    node.start(0, offset);
    running.push(node);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  };
  /** Langsames An- und Abschwellen eines Werts. */
  const swell = (param: AudioParam, hertz: number, depth: number): void => {
    const wave = ctx.createOscillator();
    const amount = ctx.createGain();
    wave.frequency.value = hertz;
    amount.gain.value = depth;
    wave.connect(amount).connect(param);
    wave.start();
    running.push(wave);
  };
  const loop = (): { gain: GainNode; value: number } => {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    return { gain, value: 0 };
  };
  const loops = { waves: loop(), wind: loop() };

  // Wellen: unten das Rollen, darüber das Zischen des Schaums, beide schwellen verschieden schnell.
  for (const [type, frequency, q, gain, hertz, rate, offset] of [
    ['lowpass', 380, 0.4, 0.5, 0.13, 1, 0],
    ['bandpass', 1500, 0.5, 0.045, 0.19, 0.9, 2.1],
  ] as const) {
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source(rate, offset).connect(filter(type, frequency, q)).connect(amp).connect(loops.waves.gain);
    swell(amp.gain, hertz, gain * 0.55);
  }
  // Wind: ein schmales Band, dessen Tonhöhe wandert.
  const band = filter('bandpass', 460, 1.6);
  const amp = ctx.createGain();
  amp.gain.value = 0.16;
  source(0.8, 3.3).connect(band).connect(amp).connect(loops.wind.gain);
  swell(band.frequency, 0.09, 150);
  swell(amp.gain, 0.23, 0.06);
  return { ctx, master, noise, loops, running };
}

/** Kurzes gefiltertes Rauschen: schwillt an, verklingt; die Farbe gleitet von `from` nach `to` Hertz. */
function burst(graph: Graph, at: number, seconds: number, from: number, to: number, gain: number, attack = 0.015): void {
  const { ctx } = graph;
  const begin = ctx.currentTime + at;
  const node = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  node.buffer = graph.noise;
  filter.type = 'bandpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(from, begin);
  filter.frequency.exponentialRampToValueAtTime(to, begin + seconds);
  amp.gain.setValueAtTime(0, begin);
  amp.gain.linearRampToValueAtTime(gain, begin + attack);
  amp.gain.linearRampToValueAtTime(0, begin + seconds);
  node.connect(filter).connect(amp).connect(graph.master);
  node.start(begin, (at * 7) % 4, seconds + 0.05);
}

function tone(graph: Graph, at: number, seconds: number, frequency: number, gain: number, wave: OscillatorType = 'sine'): void {
  const { ctx } = graph;
  const begin = ctx.currentTime + at;
  const node = ctx.createOscillator();
  const amp = ctx.createGain();
  node.type = wave;
  node.frequency.value = frequency;
  amp.gain.setValueAtTime(0, begin);
  amp.gain.linearRampToValueAtTime(gain, begin + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, begin + seconds);
  node.connect(amp).connect(graph.master);
  node.start(begin);
  node.stop(begin + seconds + 0.02);
}

const CUES: Record<Cue, (graph: Graph) => void> = {
  // Die Leine rutscht vom Poller.
  rope: (graph) => {
    burst(graph, 0, 0.22, 1300, 700, 0.12, 0.05);
    tone(graph, 0.02, 0.12, 150, 0.1, 'triangle');
  },
  splash: (graph) => {
    burst(graph, 0, 0.55, 1900, 420, 0.3);
    burst(graph, 0.09, 0.4, 900, 300, 0.18);
  },
  // Zwei dumpfe Schläge von Holz auf Holz.
  wood: (graph) => {
    tone(graph, 0, 0.14, 210, 0.13, 'triangle');
    tone(graph, 0.13, 0.12, 165, 0.09, 'triangle');
  },
  // Tuch fängt Wind.
  sail: (graph) => {
    burst(graph, 0, 0.3, 500, 260, 0.34, 0.07);
    burst(graph, 0.22, 0.5, 700, 240, 0.24, 0.1);
  },
  // Die Ente schlägt fünfmal je Sekunde.
  wings: (graph) => {
    for (let i = 0; i < 5; i += 1) burst(graph, i * 0.2, 0.13, 900, 420, 0.16 - i * 0.02, 0.04);
  },
  bell: (graph) => {
    for (const [frequency, gain, seconds] of [[523, 0.07, 3], [784, 0.035, 2.2], [1319, 0.012, 1.3]] as const) tone(graph, 0, seconds, frequency, gain);
  },
};

/** `context` liefert den laufenden Kontext oder null, wenn gerade nichts klingen soll oder kann. Wirft nie. */
export function createAmbience(context: () => BaseAudioContext | null): Ambience {
  let graph: Graph | null = null;

  function current(): Graph | null {
    const ctx = context();
    if (!ctx) return null;
    if (graph?.ctx !== ctx) graph = build(ctx);
    return graph;
  }

  return {
    level(name, value) {
      try {
        const entry = current()?.loops[name];
        if (!entry || !graph || Math.abs(entry.value - value) < STEP) return;
        entry.value = value;
        entry.gain.gain.setTargetAtTime(value, graph.ctx.currentTime, GLIDE);
      } catch {
        // Ton ist nie wichtig genug, um den Film zu stören
      }
    },
    play(cue) {
      try {
        const g = current();
        if (g) CUES[cue](g);
      } catch {
        // wie oben
      }
    },
    stop() {
      const old = graph;
      graph = null;
      if (!old) return;
      try {
        const now = old.ctx.currentTime;
        old.master.gain.setTargetAtTime(0, now, FADE_OUT / 4);
        for (const node of old.running) node.stop(now + FADE_OUT);
        setTimeout(() => old.master.disconnect(), FADE_OUT * 1000 + 100);
      } catch {
        // der Kontext ist schon geschlossen
      }
    },
  };
}
