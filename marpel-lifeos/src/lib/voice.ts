import { greetingAt } from './dates';
import { firstName } from './util';

/** Greets people aloud when they sign in, with the device's own voice. The choice is kept per device, like its volume. */
const KEY = 'lifeos-voice-off';
const speech = typeof window !== 'undefined' && 'SpeechSynthesisUtterance' in window ? window.speechSynthesis : undefined;

speech?.getVoices(); // Asking early makes the browser load them before they are needed.

export const canSpeak = !!speech;
export const voiceOn = () => { try { return localStorage.getItem(KEY) === null; } catch { return true; } };
export const setVoice = (on: boolean) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '1'); } catch { /* storage blocked: stays on */ } };

/** Phones allow speech only from a tap, and signing in takes a moment. Speaking a blank during the tap opens the way. */
export const readyVoice = () => { if (speech && voiceOn()) speech.speak(new SpeechSynthesisUtterance(' ')); };

// Held here because some browsers drop an utterance nothing refers to, and with it the news that it started.
const held: { u?: SpeechSynthesisUtterance } = {};
const say = (text: string, chooseVoice: boolean) => {
  const u = held.u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  if (chooseVoice) {
    // Some browsers also list voices that send the text to a server. Names stay on the device.
    const own = speech!.getVoices().filter((v) => v.localService && v.lang.startsWith('en'));
    u.voice = own.find((v) => v.default) ?? own.find((v) => /^en[-_]US/.test(v.lang)) ?? own[0] ?? null;
  }
  speech!.resume();
  speech!.speak(u);
  return u;
};

const PATIENCE = 1500, EXPIRES = 60_000;
export const greet = (name: string) => {
  if (!speech || !voiceOn()) return;
  const text = `${greetingAt(new Date().getHours())}, ${firstName(name)}`;
  let started = false;
  say(text, true).onstart = () => { started = true; };
  // Where the browser held it back, the next tap says it, unless so much time passed that it would only startle.
  setTimeout(() => {
    if (started) return;
    speech.cancel();
    const until = Date.now() + EXPIRES;
    window.addEventListener('click', () => { if (Date.now() < until && voiceOn()) say(text, false); }, { once: true });
  }, PATIENCE);
};
