export type TabletopCue = "order" | "clash" | "raven" | "horn" | "coin";
let context: AudioContext | undefined;
/** Small synthesized tabletop ticks; gracefully does nothing in SSR/headless environments. */
export function playTabletopCue(cue: TabletopCue, enabled = true) {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  try {
    context ??= new AudioCtor();
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    const notes: Record<TabletopCue, number[]> = { order: [520], clash: [220, 330], raven: [660, 880], horn: [174, 220], coin: [740, 990] };
    notes[cue].forEach((frequency, index) => {
      const oscillator = context!.createOscillator();
      const gain = context!.createGain();
      oscillator.type = cue === "clash" || cue === "horn" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, now + index * 0.075);
      gain.gain.setValueAtTime(0.0001, now + index * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.045, now + index * 0.075 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.075 + 0.16);
      oscillator.connect(gain); gain.connect(context!.destination);
      oscillator.start(now + index * 0.075); oscillator.stop(now + index * 0.075 + 0.17);
    });
  } catch { /* Audio is optional; never interrupt a game action. */ }
}
