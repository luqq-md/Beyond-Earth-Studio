export type AmbientTrackId = 'rain' | 'lofi' | 'coffee' | 'white';

interface ActiveTrack {
  gain: GainNode;
  stop: () => void;
}

/**
 * Zero-dependency Web Audio API Ambient Study Soundboard.
 * Synthesizes soft rain, warm Lo-Fi electric piano chords, coffee shop murmur,
 * and gentle brown/white focus noise cleanly in the browser with zero 404 files.
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private tracks = new Map<AmbientTrackId, ActiveTrack>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, color: 'white' | 'pink' | 'brown'): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let lastOut = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (color === 'white') {
        data[i] = white * 0.35;
      } else if (color === 'pink') {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 0.45;
      } else {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.2;
      }
    }
    return buffer;
  }

  setTrackVolume(id: AmbientTrackId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    if (clamped <= 0.01) {
      this.stopTrack(id);
      return;
    }

    const existing = this.tracks.get(id);
    if (existing && this.ctx && this.ctx.state !== 'closed') {
      try {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        existing.gain.gain.setTargetAtTime(clamped * 0.32, this.ctx.currentTime, 0.08);
      } catch {
        // Ignore audio scheduling glitches
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.setTargetAtTime(clamped * 0.32, ctx.currentTime, 0.12);
      gain.connect(ctx.destination);

      if (id === 'rain') {
        const src = ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(ctx, 'pink');
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.65;

        src.connect(filter);
        filter.connect(gain);
        src.start();
        this.tracks.set(id, {
          gain,
          stop: () => {
            try { src.stop(); } catch {}
            try { src.disconnect(); } catch {}
            try { filter.disconnect(); } catch {}
            try { gain.disconnect(); } catch {}
          },
        });
      } else if (id === 'white') {
        const src = ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(ctx, 'brown');
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 620;

        src.connect(lp);
        lp.connect(gain);
        src.start();
        this.tracks.set(id, {
          gain,
          stop: () => {
            try { src.stop(); } catch {}
            try { src.disconnect(); } catch {}
            try { lp.disconnect(); } catch {}
            try { gain.disconnect(); } catch {}
          },
        });
      } else if (id === 'coffee') {
        const src = ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(ctx, 'pink');
        src.loop = true;

        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.value = 440;
        formant.Q.value = 1.4;

        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.25;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain);
        lfoGain.connect(formant.frequency);

        src.connect(formant);
        formant.connect(gain);
        src.start();
        lfo.start();

        this.tracks.set(id, {
          gain,
          stop: () => {
            try { src.stop(); } catch {}
            try { lfo.stop(); } catch {}
            try { src.disconnect(); } catch {}
            try { lfo.disconnect(); } catch {}
            try { formant.disconnect(); } catch {}
            try { gain.disconnect(); } catch {}
          },
        });
      } else if (id === 'lofi') {
        // Warm gentle Lo-Fi Maj7 chord loop
        const chords = [
          [261.63, 329.63, 392.0, 493.88], // Cmaj7
          [220.0, 261.63, 329.63, 392.0], // Am7
          [174.61, 220.0, 261.63, 329.63], // Fmaj7
          [196.0, 246.94, 293.66, 349.23], // G7
        ];
        let chordIdx = 0;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 820;
        filter.connect(gain);

        const playChord = () => {
          if (!this.ctx || this.ctx.state === 'closed') return;
          try {
            const notes = chords[chordIdx % chords.length];
            chordIdx += 1;
            const now = ctx.currentTime;
            notes.forEach((freq) => {
              const osc = ctx.createOscillator();
              const noteGain = ctx.createGain();
              osc.type = 'triangle';
              osc.frequency.value = freq;
              noteGain.gain.setValueAtTime(0.001, now);
              noteGain.gain.linearRampToValueAtTime(0.08, now + 0.35);
              noteGain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
              osc.connect(noteGain);
              noteGain.connect(filter);
              osc.start(now);
              osc.stop(now + 3.5);
            });
          } catch {
            // Ignore suspended/backgrounded audio scheduling errors
          }
        };

        playChord();
        const timer = window.setInterval(playChord, 3500);
        this.tracks.set(id, {
          gain,
          stop: () => {
            window.clearInterval(timer);
            try { filter.disconnect(); } catch {}
            try { gain.disconnect(); } catch {}
          },
        });
      }
    } catch {
      // Fail silently on restricted browser audio contexts
    }
  }

  stopTrack(id: AmbientTrackId): void {
    const t = this.tracks.get(id);
    if (t) {
      t.stop();
      this.tracks.delete(id);
    }
  }

  stopAll(): void {
    Array.from(this.tracks.keys()).forEach((k) => this.stopTrack(k));
  }
}

export const ambientAudio = new AmbientSoundEngine();
