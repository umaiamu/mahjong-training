'use strict';
// 2台・2タブ・通信断・容量超過・日付変更での保存を、固定の条件で確かめる
const test = require('node:test'), assert = require('node:assert');
const { Store, progress, dayOf, uid, NEVER } = require('../src/ui/store');

class Disk { constructor() { this.d = {}; this.full = false } getItem(k) { return this.d[k] ?? null } setItem(k, v) { if (this.full) throw new Error('QuotaExceeded'); this.d[k] = String(v) } }
class DB {
  constructor() { this.d = new Map(); this.down = false; this.failOn = null; this.hold = null }
  async _net(path) { await this.hold; await null; if (this.down || this.failOn && path.startsWith(this.failOn)) throw Object.assign(new Error('x'), { code: 'unavailable' }) }
  doc(path) {
    const snap = () => ({ id: path.split('/')[1], exists: this.d.has(path), data: () => this.d.get(path) });
    return { get: async () => { await this._net(path); return snap() }, set: async v => { await this._net(path); this.d.set(path, structuredClone(v)) } };
  }
  collection(col, o = { w: [], f: null, n: 100 }) {
    const q = f => this.collection(col, { ...o, ...f });
    return {
      where: (k, op, v) => q({ w: [...o.w, [k, v]] }), orderBy: f => q({ f }), limit: n => q({ n }),
      get: async () => {
        let r = [...this.d].filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({ id: k.split('/')[1], data: () => v }));
        for (const [k, v] of o.w) r = r.filter(d => d.data()[k] >= v);
        if (o.f) r.sort((a, b) => a.data()[o.f] < b.data()[o.f] ? -1 : a.data()[o.f] > b.data()[o.f] ? 1 : 0);
        const docs = r.slice(0, o.n); await this._net(col); return { docs };     // 読み始めた時点の内容を返す
      },
    };
  }
}
const open = async (disk, db) => { globalThis.localStorage = disk; globalThis.claude = db && { use: async () => db }; const s = new Store(); if (db) await s.connect(); return s };
const on = (disk, f) => { globalThis.localStorage = disk; return f() };
const ago = n => Date.now() - n * 864e5;
const prob = (o = {}) => ({ log: '[]', p: 'm1', g: 0, reason: '', tags: [], coach: '', ...o });
const game = (o = {}) => ({ gold: 10, cats: {}, ...o });

test('保存: 端末内だけでも、開き直せば残る', async () => {
  const d = new Disk(), s = await open(d); s.addGame(game());
  assert.equal((await open(d)).stats().gold, 60);
});

test('保存: 端末に書けなかったことがわかる', async () => {
  const d = new Disk(); d.full = true; const s = await open(d); s.addGame(game());
  assert.equal(s.kept, false); d.full = false; s.addGame(game()); assert.equal(s.kept, true);
  assert.equal((await open(d)).stats().games.length, 2);
});

test('同期: 読み込みの最中に打った局が消えない', async () => {
  const d = new Disk(), db = new DB(), s = await open(d, db);
  s.addGame(game({ kyoku: 'A' })); await s.flush();
  let go; db.hold = new Promise(r => go = r);
  const reading = s.refresh();
  s.addGame(game({ kyoku: 'B' })); go(); db.hold = null;
  await reading; await s.flush(); s.addGame(game({ kyoku: 'C' })); await s.flush();
  const t = await open(new Disk(), db);
  assert.deepEqual(t.stats().games.map(g => g.kyoku).sort(), ['A', 'B', 'C']);
});

test('同期: 2台で同じ問題を解いても、報酬と進みは1回分', async () => {
  const db = new DB(), d1 = new Disk(), d2 = new Disk(), pc = await open(d1, db);
  const id = pc.addProblem(prob({ at: ago(2) })); await pc.flush();
  const sp = await open(d2, db);
  on(d1, () => assert.equal(pc.answer(id, 'm1', 3), 20)); await pc.flush();
  on(d2, () => assert.equal(sp.answer(id, 'm2', 3), 20)); await sp.flush();
  await on(d1, () => pc.refresh());
  for (const s of [pc, sp, await open(new Disk(), db)]) {
    assert.equal(s.stats().gold, 70);                       // 日ごとの50g + 20g
    assert.equal(progress(s.s.problems[id]).stage, 1);
    assert.equal(s.s.problems[id].hist.length, 2);
  }
});

test('同期: 消した問題は、別の端末で編集しても戻らない', async () => {
  const db = new DB(), d1 = new Disk(), d2 = new Disk(), pc = await open(d1, db), id = pc.addProblem(prob()); await pc.flush();
  const sp = await open(d2, db);
  on(d1, () => pc.dropProblem(id)); await pc.flush();
  on(d2, () => sp.editProblem(id, { reason: '遅れて編集' })); await sp.flush();
  assert.ok(db.d.get('problems/' + id).gone);
  assert.equal(sp.next, undefined);
});

test('同期: 理由の編集で、別の端末の解答を巻き戻さない', async () => {
  const db = new DB(), d1 = new Disk(), d2 = new Disk(), pc = await open(d1, db), id = pc.addProblem(prob({ at: ago(2) })); await pc.flush();
  const sp = await open(d2, db);
  on(d1, () => pc.answer(id, 'm1', 3)); await pc.flush();
  on(d2, () => sp.editProblem(id, { reason: 'あとから' })); await sp.flush();
  const q = db.d.get('problems/' + id);
  assert.equal(q.hist.length, 1); assert.equal(q.reason, 'あとから');
});

test('同期: 通信できない間の分は、あとで送る。一部だけの成功を「共有済み」と言わない', async () => {
  const d = new Disk(), db = new DB(), s = await open(d, db);
  db.failOn = 'days'; s.addGame(game()); await s.flush(); s.addProblem(prob()); await s.flush();
  assert.equal(s.mode, 'error');
  db.failOn = null; const t = await open(d, db);
  assert.equal(t.mode, 'db'); assert.deepEqual(t.s.dirty, {});
  assert.equal(db.d.size, 2);
});

test('同期: 1000件を超えても全部読む', async () => {
  const db = new DB();
  for (let i = 0; i < 2500; i++) db.d.set('problems/p' + i, { ...prob(), at: ago(1) + Math.floor(i / 3), hist: [], rat: 0 });
  assert.equal(Object.keys((await open(new Disk(), db)).s.problems).length, 2500);
});

test('2つのタブ: あとから保存した方で上書きしない', async () => {
  const d = new Disk(), a = await open(d), b = await open(d);
  a.addGame(game()); b.addGame(game());
  assert.equal((await open(d)).stats().games.length, 2);
});

test('復習: 期限前・削除済みは加算しない。5回正解で卒業する', async () => {
  const s = await open(new Disk()), id = s.addProblem(prob());
  assert.equal(s.answer(id, 'm1', 3), 0, '今日入れた問題は明日から');
  const day = n => ago(60 - n), q = { at: day(0), hist: [] };
  for (const [n, stage] of [[1, 1], [4, 2], [11, 3], [25, 4], [55, 5]]) { q.hist.push({ at: day(n), p: 'm1', g: 3 }); assert.equal(progress(q).stage, stage) }
  assert.equal(progress(q).due, NEVER);
  const miss = { at: day(0), hist: [{ at: day(1), p: 'm1', g: 3 }, { at: day(4), p: 'm1', g: 0 }] };
  assert.deepEqual(progress(miss), { stage: 0, due: dayOf(new Date(day(5))) });
  s.dropProblem(id); assert.equal(s.answer(id, 'm1', 3), 0);
});

test('復習: 1日に出すのは10問まで', async () => {
  const s = await open(new Disk());
  for (let i = 0; i < 15; i++) s.addProblem(prob({ at: ago(3) }));
  assert.equal(s.due.length, 10);
  for (let i = 0; i < 10; i++) s.answer(s.due[0][0], 'm1', 3);
  assert.equal(s.due.length, 0); assert.equal(s.waiting.length, 5);
});

test('記録: 同じ瞬間にたくさん作っても、番号が重ならない', () => {
  assert.equal(new Set(Array.from({ length: 100000 }, uid)).size, 100000);
});

test('記録: 対局の結果をあとから直せる(ダブロン)', async () => {
  const db = new DB(), s = await open(new Disk(), db), ref = s.addGame(game({ result: '他家の和了' })); await s.flush();
  s.editGame(ref, { result: 'ロン 8,000点' }); await s.flush();
  assert.equal((await open(new Disk(), db)).stats().games[0].result, 'ロン 8,000点');
});
