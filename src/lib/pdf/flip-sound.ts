/**
 * Synthesised paper page-turn: a filtered-noise "swish" that rises, then a soft "landing" thump.
 * Generated with Web Audio, so no audio asset is shipped.
 */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio() {
	ctx ??= new AudioContext();
	if (ctx.state === 'suspended') ctx.resume().catch(() => {});
	if (!noise) {
		const len = Math.floor(ctx.sampleRate * 0.6);
		noise = ctx.createBuffer(1, len, ctx.sampleRate);
		const d = noise.getChannelData(0);
		// crinkly paper: white noise with random grain bursts
		let grain = 1;
		for (let i = 0; i < len; i++) {
			if (i % 220 === 0) grain = 0.35 + Math.random() ** 3 * 0.9;
			d[i] = (Math.random() * 2 - 1) * grain;
		}
	}
	return { ctx, noise };
}

/** Browsers start audio suspended; call from a click/key handler so later flips (e.g. wheel) can sound. */
export function primeFlipSound() {
	try {
		audio();
	} catch {
		/* audio unsupported */
	}
}

export function playFlipSound(volume = 0.5) {
	let a: ReturnType<typeof audio>;
	try {
		a = audio();
	} catch {
		return;
	}
	const { ctx, noise } = a;
	const t = ctx.currentTime;
	const src = ctx.createBufferSource();
	src.buffer = noise;
	src.playbackRate.value = 0.85 + Math.random() * 0.3; // no two flips sound identical

	const band = ctx.createBiquadFilter();
	band.type = 'bandpass';
	band.Q.value = 0.7;
	band.frequency.setValueAtTime(1200, t);
	band.frequency.exponentialRampToValueAtTime(4200, t + 0.22);
	band.frequency.exponentialRampToValueAtTime(900, t + 0.5);

	const high = ctx.createBiquadFilter();
	high.type = 'highpass';
	high.frequency.value = 300;

	const gain = ctx.createGain();
	const g = gain.gain;
	g.setValueAtTime(0.0001, t);
	g.exponentialRampToValueAtTime(volume * 0.55, t + 0.06); // lift
	g.exponentialRampToValueAtTime(volume * 0.25, t + 0.2); // swish
	g.exponentialRampToValueAtTime(volume, t + 0.3); // page lands
	g.exponentialRampToValueAtTime(0.0001, t + 0.55);

	src.connect(band).connect(high).connect(gain).connect(ctx.destination);
	src.start(t);
	src.stop(t + 0.6);
}
