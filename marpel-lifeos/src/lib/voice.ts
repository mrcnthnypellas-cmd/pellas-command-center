/** Greets people aloud when they sign in, with the device's own voice. The choice is kept per device, like its volume. */
const KEY = 'lifeos-voice-off';
const speech = typeof window !== 'undefined' && 'SpeechSynthesisUtterance' in window ? window.speechSynthesis : undefined;

export const canSpeak = !!speech;
export const voiceOn = () => { try { return localStorage.getItem(KEY) === null; } catch { return true; } };
export const setVoice = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '1'); } catch { /* storage blocked: stays on */ } };

/** iPhones allow speech only from a tap, and signing in takes a moment. Speaking nothing during the tap opens the way. */
export const readyVoice = () => { if (speech && voiceOn()) speech.speak(new SpeechSynthesisUtterance('')); };

export const greet = (name: string) => {
  if (!speech || !voiceOn()) return;
  const u = new SpeechSynthesisUtterance(`Welcome, ${name.trim().split(/\s+/)[0]}`);
  u.lang = 'en-US';
  // Some browsers also list voices that send the text to a server. Names stay on the device.
  const own = speech.getVoices().filter((v) => v.localService && v.lang.startsWith('en'));
  u.voice = own.find((v) => v.default) ?? own.find((v) => /^en[-_]US/.test(v.lang)) ?? own[0] ?? null;
  speech.cancel();
  speech.speak(u);
};
