/**
 * Every sound in the game is synthesised with Web Audio: no files to fetch,
 * nothing for the content security policy to allow, and nothing plays until
 * the visitor turns sound on (which is also the user gesture browsers require
 * before audio may start).
 */

type Wave = OscillatorType;

class SoundEngine {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private sfxBus: GainNode | null = null;
    private ambientBus: GainNode | null = null;
    private servoGain: GainNode | null = null;
    private noiseBuffer: AudioBuffer | null = null;
    private enabled = false;
    private servoLevel = 0;
    /** Resuming takes a moment; the sound that goes with the gesture may queue until then. */
    private startingUntil = 0;
    private blipTimer: ReturnType<typeof setTimeout> | null = null;

    get on() {
        return this.enabled;
    }

    /** Must be called from a user gesture the first time. */
    enable() {
        if (typeof window === "undefined") return;
        if (!this.ctx) this.build();
        if (!this.ctx || !this.master) return;
        void this.ctx.resume();
        this.startingUntil = performance.now() + 250;
        this.enabled = true;
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.15);
        this.scheduleBlip();
    }

    disable() {
        this.enabled = false;
        if (this.blipTimer) clearTimeout(this.blipTimer);
        if (!this.ctx || !this.master) return;
        this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
        const ctx = this.ctx;
        setTimeout(() => {
            if (!this.enabled) void ctx.suspend();
        }, 400);
    }

    /** Pause everything while the tab is hidden, without forgetting the setting. */
    setHidden(hidden: boolean) {
        if (!this.ctx || !this.enabled) return;
        void (hidden ? this.ctx.suspend() : this.ctx.resume());
    }

    private build() {
        const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        const ctx = new AudioCtor();
        this.ctx = ctx;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.ratio.value = 4;
        compressor.connect(ctx.destination);

        this.master = ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(compressor);

        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = 0.55;
        this.sfxBus.connect(this.master);

        this.ambientBus = ctx.createGain();
        this.ambientBus.gain.value = 0.32;
        this.ambientBus.connect(this.master);

        const length = ctx.sampleRate * 2;
        this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

        this.buildAmbient(ctx, this.ambientBus);
        this.buildServo(ctx, this.sfxBus);
    }

    /** A low, slowly breathing drone with a faint airy shimmer on top. */
    private buildAmbient(ctx: AudioContext, out: GainNode) {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 260;
        filter.Q.value = 0.7;
        const drone = ctx.createGain();
        drone.gain.value = 0.1;
        filter.connect(drone).connect(out);

        for (const [frequency, detune] of [[55, -6], [82.4, 5], [110, 3]] as const) {
            const osc = ctx.createOscillator();
            osc.type = "sawtooth";
            osc.frequency.value = frequency;
            osc.detune.value = detune;
            osc.connect(filter);
            osc.start();
        }

        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.06;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 140;
        lfo.connect(lfoDepth).connect(filter.frequency);
        lfo.start();

        const air = ctx.createBufferSource();
        air.buffer = this.noiseBuffer;
        air.loop = true;
        const airFilter = ctx.createBiquadFilter();
        airFilter.type = "bandpass";
        airFilter.frequency.value = 2400;
        airFilter.Q.value = 0.6;
        const airGain = ctx.createGain();
        airGain.gain.value = 0.012;
        air.connect(airFilter).connect(airGain).connect(out);
        air.start();
    }

    /** The bot's motor: band-passed noise whose level follows walking speed. */
    private buildServo(ctx: AudioContext, out: GainNode) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 1300;
        band.Q.value = 6;
        const hum = ctx.createOscillator();
        hum.type = "square";
        hum.frequency.value = 96;
        const humFilter = ctx.createBiquadFilter();
        humFilter.type = "lowpass";
        humFilter.frequency.value = 400;
        const humGain = ctx.createGain();
        humGain.gain.value = 0.18;
        this.servoGain = ctx.createGain();
        this.servoGain.gain.value = 0;
        src.connect(band).connect(this.servoGain);
        hum.connect(humFilter).connect(humGain).connect(this.servoGain);
        this.servoGain.connect(out);
        src.start();
        hum.start();
    }

    private scheduleBlip() {
        if (this.blipTimer) clearTimeout(this.blipTimer);
        this.blipTimer = setTimeout(() => {
            if (!this.enabled) return;
            const notes = [1568, 1760, 2093, 2349];
            this.tone(notes[Math.floor(Math.random() * notes.length)], 0.09, "sine", 0.035, 0, undefined, this.ambientBus);
            this.scheduleBlip();
        }, 4000 + Math.random() * 7000);
    }

    /** Suspended audio has a frozen clock: anything queued then would all play at once later. */
    private get audible() {
        return this.enabled && (this.ctx?.state === "running" || performance.now() < this.startingUntil);
    }

    /**
     * Retries audio the browser blocked, e.g. when the tour was started from a
     * gamepad, which does not count as a user gesture. Call from one that does.
     */
    unlock() {
        if (this.enabled && this.ctx?.state === "suspended") void this.ctx.resume();
    }

    private tone(frequency: number, duration: number, type: Wave, gain: number, delay = 0, slideTo?: number, bus = this.sfxBus) {
        if (!this.audible || !this.ctx || !bus) return;
        const ctx = this.ctx;
        const at = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, at);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + duration);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, at);
        env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        osc.connect(env).connect(bus);
        osc.start(at);
        osc.stop(at + duration + 0.05);
    }

    private noise(duration: number, frequency: number, gain: number, delay = 0, type: BiquadFilterType = "bandpass") {
        if (!this.audible || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
        const ctx = this.ctx;
        const at = ctx.currentTime + delay;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = 1.2;
        const env = ctx.createGain();
        env.gain.setValueAtTime(gain, at);
        env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        src.connect(filter).connect(env).connect(this.sfxBus);
        src.start(at, Math.random());
        src.stop(at + duration + 0.05);
    }

    /** Called every frame with 0–1 effort; only touches the graph on change. */
    servo(level: number) {
        if (!this.ctx || !this.servoGain) return;
        const target = this.enabled ? Math.min(1, level) * 0.05 : 0;
        if (Math.abs(target - this.servoLevel) < 0.002) return;
        this.servoLevel = target;
        this.servoGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }

    step(alt: boolean) {
        this.tone(alt ? 1900 : 1700, 0.045, "triangle", 0.05, 0, alt ? 1300 : 1150);
        this.noise(0.03, 5200, 0.04);
    }

    jump() {
        this.tone(380, 0.22, "square", 0.04, 0, 980);
        this.tone(760, 0.18, "sine", 0.05, 0.02, 1500);
    }

    land() {
        this.tone(180, 0.12, "sine", 0.12, 0, 70);
        this.noise(0.08, 900, 0.07, 0, "lowpass");
    }

    launch() {
        this.tone(220, 0.5, "sawtooth", 0.05, 0, 1400);
        this.noise(0.45, 1800, 0.09);
    }

    /** Pitch climbs with quick successive pickups. */
    bolt(combo: number) {
        const base = 1046.5 * Math.pow(2, Math.min(combo, 12) / 12);
        this.tone(base, 0.12, "sine", 0.11);
        this.tone(base * 1.5, 0.22, "triangle", 0.07, 0.055);
    }

    open() {
        this.tone(660, 0.09, "square", 0.035);
        this.tone(990, 0.14, "sine", 0.07, 0.05);
    }

    close() {
        this.tone(880, 0.08, "sine", 0.06);
        this.tone(560, 0.12, "sine", 0.05, 0.05);
    }

    select() {
        this.tone(1320, 0.05, "square", 0.03);
    }

    travel() {
        this.tone(300, 0.6, "sawtooth", 0.04, 0, 1200);
        this.noise(0.6, 2600, 0.06);
    }

    correct() {
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.08, i * 0.07));
    }

    wrong() {
        this.tone(220, 0.18, "square", 0.05, 0, 150);
        this.tone(180, 0.26, "square", 0.05, 0.12, 110);
    }

    victory() {
        const melody = [523, 659, 784, 1047, 988, 1047, 1319];
        melody.forEach((f, i) => this.tone(f, i === melody.length - 1 ? 0.6 : 0.16, "triangle", 0.09, i * 0.11));
        melody.forEach((f, i) => this.tone(f / 2, 0.14, "square", 0.025, i * 0.11));
    }
}

export const sound = new SoundEngine();
