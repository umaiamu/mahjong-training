'use strict';
/*
 * 効果音とかけ声。
 *   効果音: その場で合成する(音のファイルを持たない)。
 *   かけ声: 端末の読み上げ機能で「ポン」「リーチ」などと言う。日本語の声がない端末では黙る。
 * ブラウザーは、ページを一度も操作していないうちは音を出させないので、最初の操作で準備する。
 */
const VOL = [0, .3, .75];                      // 効果音 なし / 小 / 大
const VOICE = { lizhi: 'リーチ', peng: 'ポン', chi: 'チー', gang: 'カン', rong: 'ロン', zimo: 'ツモ' };
const SE = { lizhi: 'lizhi', peng: 'call', chi: 'call', gang: 'call', rong: 'hule', zimo: 'hule' };
const PITCH = [1.05, .85, 1.25, .95];          // 自分・下家・対面・上家で、声の高さを少し変える

const o = { se: 1, voice: 1, mute: 0 };
let ctx = null, out = null, noise = null, ja;   // ja: undefined まだ声の一覧がない / null 日本語の声がない

const level = () => o.mute ? 0 : VOL[o.se] || 0;
const voiceOn = () => !o.mute && !!o.voice && 'speechSynthesis' in globalThis;

function set(v) {
  Object.assign(o, v);
  if (out) out.gain.value = level();
  if (!voiceOn()) hush();
}

function unlock() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}   // iPhoneで、ほかのアプリの動画の音を止めずに重ねる
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC() } catch { return }
    out = ctx.createGain(); out.gain.value = level(); out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // iPhoneは、操作の中で一度読み上げておくと、あとから声を出せる
    if (voiceOn()) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u) }
  }
  if (ctx.state != 'running') ctx.resume().catch(() => {});
}

function env(g, t, peak, dur) {
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + .004);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
}
function tone(f, at, dur, peak = .4, type = 'sine', to) {
  const t = ctx.currentTime + at, v = ctx.createOscillator(), g = ctx.createGain();
  v.type = type; v.frequency.setValueAtTime(f, t);
  if (to) v.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, peak, dur); v.connect(g).connect(out); v.start(t); v.stop(t + dur + .05);
}
function hiss(at, dur, f, q, peak) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
  env(g, t, peak, dur); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + dur + .05);
}

const SOUNDS = {
  dapai(k = 1) { hiss(0, .045, 2600, 2.5, .9 * k); tone(1900, 0, .035, .2 * k, 'triangle') },   // 牌を置く「コッ」
  turn()   { tone(1568, 0, .22, .22); tone(3136, 0, .12, .05) },                                // 自分の番
  ask()    { tone(988, 0, .14, .3); tone(1480, .11, .26, .3) },                                 // 鳴けるか、和了できる
  call()   { tone(330, 0, .16, .55, 'triangle', 140); hiss(0, .07, 900, 1.5, .5) },             // ポン・チー・カン
  lizhi()  { [784, 988, 1319, 1568].forEach((f, i) => tone(f, i * .06, .32, .26)) },
  hule()   { [[131, .5], [262, .3], [393, .22], [524, .16], [786, .1]].forEach(([f, p]) => tone(f * (1 + (Math.random() - .5) * .004), 0, 1.6, p)); hiss(0, .12, 600, 1, .4) },
  pingju() { tone(523, 0, .3, .3, 'triangle'); tone(392, .2, .5, .3, 'triangle') },
  dora()   { tone(2093, 0, .25, .12); tone(2637, .07, .3, .1) },                                // 新しいドラ
  gold()   { [0, .09, .2].forEach((at, i) => { tone(2637 + i * 220, at, .35, .14); tone(3951 + i * 160, at + .01, .25, .07) }) },
  ok()     { tone(1047, 0, .16, .3); tone(1568, .12, .4, .3) },
  ng()     { tone(392, 0, .2, .3, 'triangle'); tone(311, .16, .4, .3, 'triangle') },
};

function play(name, ...a) {
  if (!name || !ctx || !level() || ctx.state != 'running') return;
  try { SOUNDS[name](...a) } catch {}
}

function pickVoice() {
  const vs = speechSynthesis.getVoices();
  ja = vs.length ? vs.find(v => /^ja/i.test(v.lang)) || null : undefined;
}
// true: 日本語の声がある / false: ない / null: まだわからない
function hasVoice() {
  if (!('speechSynthesis' in globalThis)) return false;
  if (!ja) pickVoice();
  return ja === undefined ? null : !!ja;
}

function speak(text, who = 0) {
  if (!voiceOn() || !text) return;
  if (!ja) pickVoice();
  if (ja === null) return;      // 英語の声で「ポン」と読ませない
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();   // 前の声が残っていたら打ち切る
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; if (ja) u.voice = ja;
    u.rate = 1.15; u.pitch = PITCH[who] ?? 1;
    speechSynthesis.speak(u);
  } catch {}
}

// 対局中の発声(ポン・リーチ・ロンなど)。who: 0 自分 / 1 下家 / 2 対面 / 3 上家
function say(name, who) { play(SE[name]); speak(VOICE[name], who) }
function hush() { try { globalThis.speechSynthesis?.cancel() } catch {} }

if (typeof addEventListener == 'function') {
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged', pickVoice);
}

module.exports = { set, play, say, speak, hush, hasVoice };
