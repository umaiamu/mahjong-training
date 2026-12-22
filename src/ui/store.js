'use strict';
/*
 * 記録の保存。
 *   days/<日付>.<端末>   その日その端末の対局と復習の一覧
 *   problems/<id>        復習問題(局面・選んだ牌・解答の履歴)。消した問題は { at, gone } だけ残す
 *
 * 端末内(localStorage)に必ず書き、claude.ai上なら共有の保存先(db)にも書く。送れていない分は dirty に残す。
 * PCとスマホ、複数のタブで同じ記録を触っても消えないよう、上書きはせず必ず merge で合わせる。
 * 出題の進み具合と金塊の合計は保存せず、履歴から毎回計算する(合わせた結果が順番によらず同じになる)。
 */
const KEY = globalThis.STORE_KEY || 'mahjong-training.v1';     // 試作版のページは、安定版と混ざらないように別の名前を使う(tools/site.js)
const STEPS = [1, 3, 7, 14, 30];           // 正解するたびに、次に出す間隔(日)を延ばす
const DAILY = 10;                          // 1日に出す復習の上限
const NEVER = '9999-12-31';

const pad = n => String(n).padStart(2, '0');
const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (n, at = Date.now()) => { const d = new Date(at); d.setDate(d.getDate() + n); return dayOf(d) };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12).padEnd(10, '0');     // 続けて作っても重ならない長さにする。重なると前の記録が上書きされる

// 次に出す日。期限より前の解答(別の端末と重なった分)は数えない
function progress(q) {
  let stage = 0, due = addDays(STEPS[0], q.at);
  for (const h of q.hist) {
    if (dayOf(new Date(h.at)) < due) continue;
    stage = h.g >= 2 ? stage + 1 : 0;
    due = stage < STEPS.length ? addDays(STEPS[stage], h.at) : NEVER;
  }
  return { stage, due };
}

// 同じものは新しい方(v が大きい方)を残して、両方の一覧を合わせる
function union(a = [], b = [], id) {
  const m = new Map();
  for (const x of [...a, ...b]) { const k = id(x), y = m.get(k); if (!y || (x.v || 0) > (y.v || 0)) m.set(k, x) }
  return [...m.values()].sort((x, y) => x.at - y.at);
}
const merge = {
  days: (a, b) => !a || !b ? a || b : { ...a, games: union(a.games, b.games, g => g.id || g.at), drills: union(a.drills, b.drills, d => d.id + d.at) },
  problems: (a, b) => {
    if (!a || !b) return a || b;
    if (a.gone || b.gone) return a.gone ? a : b;
    const t = (b.rat || 0) > (a.rat || 0) ? b : a;
    return { ...a, hist: union(a.hist, b.hist, h => h.at + h.p), rat: t.rat || 0, reason: t.reason, tags: t.tags, coach: t.coach };
  },
};
const copy = o => o && JSON.parse(JSON.stringify(o));

class Store {
  constructor() {
    this.s = { dev: uid().slice(-6), days: {}, problems: {}, dirty: {}, opt: {}, ...this._read() };
    this.mode = 'local';        // local | loading | db | error
    this.kept = true;           // 端末内に書けているか
    this.onchange = () => {};
    globalThis.addEventListener?.('storage', e => { if (e.key == KEY) { this._adopt(); this.onchange() } });
    globalThis.addEventListener?.('online', () => this.flush());
  }

  /* 端末内 */
  _read() { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
  _adopt(sent) {                // 他のタブが書いた分を取り込む
    const o = this._read(); if (!o) return;
    for (const col of ['days', 'problems']) for (const id in o[col]) this.s[col][id] = merge[col](this.s[col][id], o[col][id]);
    for (const p in o.dirty) if (p != sent) this.s.dirty[p] = 1;
  }
  _local(sent) {
    this._adopt(sent);
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); this.kept = true } catch { this.kept = false }
  }

  /* 共有の保存先 */
  async connect() {
    if (!globalThis.claude?.use) return;
    this.mode = 'loading'; this.onchange();
    const timer = setTimeout(() => { if (this.mode == 'loading') { this.mode = 'error'; this.onchange() } }, 12000);
    try {
      this.db = await globalThis.claude.use('db');
      if (this.db) await this.refresh(); else this.mode = 'local';
    } catch { this.mode = 'error' }
    clearTimeout(timer); this.onchange();
  }

  async _all(col, field) {      // 1回に読めるのは1000件までなので、続きを読む
    const out = new Map(); let from;
    for (;;) {
      let q = this.db.collection(col);
      if (from != null) q = q.where(field, '>=', from);
      const { docs } = await q.orderBy(field).limit(1000).get(), n = out.size;
      for (const d of docs) out.set(d.id, copy(d.data()));
      if (docs.length < 1000 || out.size == n) return out;
      from = docs.at(-1).data()[field];
    }
  }
  async refresh() {
    if (!this.db) return;
    try {
      const [days, problems] = await Promise.all([this._all('days', 'day'), this._all('problems', 'at')]);
      for (const [id, v] of days) this.s.days[id] = merge.days(this.s.days[id], v);
      for (const [id, v] of problems) this.s.problems[id] = merge.problems(this.s.problems[id], v);
    } catch { this.mode = 'error'; this.onchange(); return }
    this._local();
    await this.flush();
  }

  _save(path) { this.rev = (this.rev || 0) + 1; this.s.dirty[path] = this.rev; this._local(); this.onchange(); this.flush() }
  flush() { return this._busy = this._busy || this._flush().finally(() => { this._busy = null }) }
  async _flush() {
    if (!this.db) return;
    const failed = new Set(); let path;
    while ((path = Object.keys(this.s.dirty).find(p => !failed.has(p)))) {
      const [col, id] = path.split('/'), rev = this.s.dirty[path], ref = this.db.doc(path);
      try {
        const cur = await ref.get(), v = merge[col](this.s[col][id], cur.exists ? copy(cur.data()) : null);
        if (v) { await ref.set(copy(v)); this.s[col][id] = merge[col](this.s[col][id], v) }
        if (this.s.dirty[path] === rev) { delete this.s.dirty[path]; this._local(path) }     // 送信中に変わっていたら、もう一度送る
      } catch (e) {
        failed.add(path);
        if (e.code != 'invalid_argument') break;       // 通信の失敗は、残りも送らずに次の機会を待つ
      }
    }
    this.mode = Object.keys(this.s.dirty).length ? 'error' : 'db';
    this.onchange();
  }

  /* 記録 */
  _today() {
    const day = dayOf(), id = `${day}.${this.s.dev}`;
    return [id, this.s.days[id] = this.s.days[id] || { day, dev: this.s.dev, games: [], drills: [] }];
  }
  addGame(g) { const [id, d] = this._today(), x = { id: uid(), at: Date.now(), ...g }; d.games.push(x); this._save('days/' + id); return [id, x.id] }
  editGame([id, gid], f) {
    const d = this.s.days[id], i = d.games.findIndex(g => g.id == gid);
    d.games[i] = { ...d.games[i], ...f, v: (d.games[i].v || 0) + 1 }; this._save('days/' + id);
  }

  addProblem(p) { const id = uid(); this.s.problems[id] = { at: Date.now(), hist: [], rat: 0, ...p }; this._save('problems/' + id); return id }
  editProblem(id, f) { const q = this.s.problems[id]; if (q && !q.gone) { Object.assign(q, f, { rat: Date.now() }); this._save('problems/' + id) } }
  dropProblem(id) { const q = this.s.problems[id]; if (q) { this.s.problems[id] = { at: q.at, gone: Date.now() }; this._save('problems/' + id) } }

  // 解答を記録して、もらえる金塊を返す。他の端末で解答済み・削除済みなら 0
  answer(id, p, g) {
    const q = this.s.problems[id]; if (!q || q.gone) return 0;
    const { due } = progress(q); if (due > dayOf()) return 0;
    q.hist.push({ at: Date.now(), p, g });
    if (progress(q).due == NEVER) this.dropProblem(id); else this._save('problems/' + id);
    const gold = g >= 2 ? 20 : 5, [day, d] = this._today();
    d.drills.push({ id: `${id}@${due}`, at: Date.now(), g, gold }); this._save('days/' + day);
    return gold;
  }

  setOpt(k, v) { this.s.opt[k] = v; this._local(); this.onchange() }
  opt(k, d) { return this.s.opt[k] ?? d }

  get _list() { return Object.entries(this.s.problems).filter(([, p]) => !p.gone).map(([id, p]) => [id, { ...p, ...progress(p) }]).sort((a, b) => a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : a[1].at - b[1].at) }
  get waiting() { const t = dayOf(); return this._list.filter(([, p]) => p.due <= t) }
  get due()     { return this.waiting.slice(0, Math.max(0, DAILY - this.stats().drilled)) }      // 今日の残り
  get next()    { const t = dayOf(); return this._list.find(([, p]) => p.due > t && p.due != NEVER) }

  // 合計は毎回記録から数え直す。同じ出題への報酬は、2台で解いても1回分
  stats() {
    const days = Object.values(this.s.days), games = days.flatMap(d => d.games).sort((a, b) => b.at - a.at), today = dayOf();
    const drills = new Map();
    for (const d of days) for (const x of d.drills) { const k = x.id.includes('@') ? x.id : x.id + x.at; if (!(drills.get(k)?.gold >= x.gold)) drills.set(k, { gold: x.gold, day: d.day }) }
    const act = new Set(days.filter(d => d.games.length || d.drills.length).map(d => d.day));
    const gold = games.reduce((a, g) => a + (+g.gold || 0), 0) + [...drills.values()].reduce((a, d) => a + (+d.gold || 0), 0) + act.size * 50;
    let streak = 0; const d = new Date(); if (!act.has(dayOf(d))) d.setDate(d.getDate() - 1);
    while (act.has(dayOf(d))) { streak++; d.setDate(d.getDate() - 1) }
    const cats = {};
    for (const g of games.slice(0, 40)) for (const [k, [n, s]] of Object.entries(g.cats || {})) { const c = cats[k] = cats[k] || [0, 0]; c[0] += n; c[1] += s }
    return { games, gold, streak, cats, days: act.size, today: act.has(today), drilled: [...drills.values()].filter(x => x.day == today).length };
  }
}

const LEVELS = [
  [0, '金メッキ', ''], [300, '金箔', '屏風に金箔の継ぎ目が入ります'], [1000, '18金', '卓の四隅に金の飾りがつきます'],
  [3000, '純金', '屏風に雲がたなびきます'], [8000, '大富豪', '金塊の後ろに後光が差します'], [20000, '黄金郷', '鶴が舞い降ります'],
];
function level(gold) {
  let i = 0; while (LEVELS[i + 1] && gold >= LEVELS[i + 1][0]) i++;
  return { i, name: LEVELS[i][1], from: LEVELS[i][0], next: LEVELS[i + 1] && { at: LEVELS[i + 1][0], name: LEVELS[i + 1][1], what: LEVELS[i + 1][2] } };
}

module.exports = { Store, level, dayOf, progress, merge, uid, NEVER };
