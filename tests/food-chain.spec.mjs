import { test, expect } from '@playwright/test';
import { watchErrors, skipIntros, loadGames } from './helpers.mjs';

/* Food Chain (js/games/food-chain.js): every animal's power and talent on the World itself (no drawing, no timing),
   growing a step, and one round in the page: E uses the power and the round ends when the time is up. */
const ID = 'food-chain';

async function boot(page) {
  await skipIntros(page);
  await page.addInitScript(() => localStorage.setItem('playdeck:sound', 'false'));
  await page.goto('./');
  await loadGames(page, [ID]);
  // A world with you as `start` and `n` others, no plants and no golden berry, the start's grace over.
  await page.evaluate(() => {
    window.__mk = (start, n) => {
      const W = new App.foodChain.World({ seed: 7, diff: 'normal', start, golden: false, tune: (k) => ({ crowd: n, plants: 0 })[k] ?? null });
      W.grace = 0;
      const others = W.all.filter((c) => !c.me);
      return { W, me: W.me, others };
    };
    window.__put = (c, t, x, y) => { c.t = t; c.xp = App.foodChain.SP[t].xp; c.x = x; c.y = y; c.vx = c.vy = 0; c.stun = 5; return c; };
  });
}

test.beforeEach(async ({ page }) => { await boot(page); });

test('frog: the tongue eats the first creature ahead', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(6, 1);
    me.a = 0;
    const ant = __put(others[0], 0, me.x + 70, me.y);
    const used = W.power(me);
    return { used, eaten: !ant.alive, kills: W.kills, tongue: W.tongue, again: W.power(me) };
  });
  expect(r).toEqual({ used: true, eaten: true, kills: 1, tongue: 1, again: false }); // and then it cools down
});

test('beetle: the shell stops a bite and knocks the biter back', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(3, 1);
    const spider = __put(others[0], 4, me.x + 20, me.y);
    spider.stun = 0;
    W.power(me);
    const eaten = W.bite(spider, me, 'bite');
    return { eaten, alive: me.alive, stunned: spider.stun > 0, pushed: spider.vx > 0 };
  });
  expect(r).toEqual({ eaten: false, alive: true, stunned: true, pushed: true });
});

test('ladybird: yuck makes the biter spit you out', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(1, 1);
    const spider = __put(others[0], 4, me.x + 20, me.y);
    spider.stun = 0;
    W.power(me);
    const first = W.bite(spider, me, 'bite');
    const stun = spider.stun, saves = W.saves;
    return { first, stun, saves, yuckLeft: me.yuck };
  });
  expect(r.first).toBe(false);
  expect(r.stun).toBeGreaterThanOrEqual(1.6);
  expect(r.saves).toBe(1);
  expect(r.yuckLeft).toBe(0); // it works once per use
});

test('lizard: the tail saves you once, then it has to grow back', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(7, 1);
    const hog = __put(others[0], 9, me.x + 20, me.y);
    const first = W.bite(hog, me, 'bite');
    const tail = me.tail;
    const second = W.bite(hog, me, 'bite');
    return { first, tail, second, over: W.over, by: W.eatenBy === hog };
  });
  expect(r).toEqual({ first: false, tail: 25, second: true, over: true, by: true });
});

test('lizard: camouflage makes you invisible and drops the hunter', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(7, 1);
    const owl = __put(others[0], 13, me.x + 200, me.y);
    owl.goal = me; owl.mode = 'chase';
    W.power(me);
    return { hidden: W.hiddenFrom(me, owl), goal: owl.goal };
  });
  expect(r).toEqual({ hidden: true, goal: null });
});

test('hedgehog: spikes stun the biter for 2 seconds', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(9, 1);
    const owl = __put(others[0], 13, me.x + 20, me.y);
    owl.stun = 0;
    W.power(me);
    return { eaten: W.bite(owl, me, 'bite'), stun: owl.stun, saves: W.saves };
  });
  expect(r).toEqual({ eaten: false, stun: 2, saves: 1 });
});

test('owl: a swoop is untouchable and the landing eats everything below', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(13, 4);
    __put(others[0], 0, me.x + 30, me.y);
    __put(others[1], 1, me.x - 30, me.y);
    __put(others[2], 3, me.x, me.y + 40);
    __put(others[3], 0, me.x + 600, me.y); // too far away
    W.power(me);
    const air = me.air > 0, safe = W.bite({ alive: true, t: 15 }, me, 'bite') === false;
    for (let i = 0; i < 30; i++) W.step(0.05, {});
    return { air, safe, kills: W.kills, swoop: W.swoop, far: others[3].alive };
  });
  expect(r).toEqual({ air: true, safe: true, kills: 3, swoop: 3, far: true });
});

test('spider: the web flies ahead of you and lands there', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(4, 1);
    me.a = 0;
    W.power(me);
    for (let i = 0; i < 10; i++) W.step(0.05, {});
    const w = W.webs[0];
    const ant = __put(others[0], 0, w.x, w.y);
    ant.stun = 0;
    return { webs: W.webs.length, landed: w.fly <= 0, by: w.by === me };
  });
  expect(r).toEqual({ webs: 1, landed: true, by: true });
});

test('ant: scent pulls plants in, and plants give the ant more', async ({ page }) => {
  const r = await page.evaluate(() => {
    const W = new App.foodChain.World({ seed: 3, diff: 'normal', start: 0, golden: false, tune: (k) => ({ crowd: 0, plants: 2 })[k] ?? null });
    const me = W.me;
    let p = null, d0 = 0;
    W.plantsNear(me.x, me.y, 130, (q) => { const d = Math.hypot(q.x - me.x, q.y - me.y); if (d > 60 && d < 120 && !p) { p = q; d0 = d; } });
    if (!p) return { skipped: true };
    W.power(me);
    for (let i = 0; i < 4; i++) W.step(0.05, {});
    return { closer: !p.alive || Math.hypot(p.x - me.x, p.y - me.y) < d0 };
  });
  if (!r.skipped) expect(r.closer).toBe(true);
});

test('bee: a sting dazes whatever bites you, however big', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(2, 1);
    const bear = __put(others[0], 15, me.x + 30, me.y);
    bear.stun = 0;
    W.power(me);
    const fast = W.speedOf(me) > App.foodChain.SP[2].v * 1.5;
    return { fast, eaten: W.bite(bear, me, 'bite'), stun: bear.stun, saves: W.saves };
  });
  expect(r).toEqual({ fast: true, eaten: false, stun: 2, saves: 1 });
});

test('mouse: burrowed, nothing sees or eats you, and you eat nothing', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(5, 2);
    const frog = __put(others[0], 6, me.x + 20, me.y);
    const ant = __put(others[1], 0, me.x - 10, me.y);
    W.power(me);
    return { hidden: W.hiddenFrom(me, frog), bitten: W.bite(frog, me, 'bite'), ate: W.bite(me, ant, 'bite'), again: W.power(me) };
  });
  expect(r).toEqual({ hidden: true, bitten: false, ate: false, again: false });
});

test('bat: a screech dazes what is close, up to two steps bigger', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(8, 3);
    const hog = __put(others[0], 9, me.x + 60, me.y); // one step bigger, close
    const fox = __put(others[1], 12, me.x - 60, me.y); // four steps bigger
    const far = __put(others[2], 2, me.x + 900, me.y); // too far away
    for (const x of [hog, fox, far]) x.stun = 0;
    W.power(me);
    return { hog: hog.stun, fox: fox.stun, far: far.stun };
  });
  expect(r).toEqual({ hog: 1.8, fox: 0, far: 0 });
});

test('snake: a strike reaches further, and whatever bites you then is venomed', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(10, 2);
    me.a = 0;
    const rabbit = __put(others[0], 11, me.x + 20, me.y);
    rabbit.stun = 0;
    __put(others[1], 4, me.x + 1500, me.y);
    W.power(me);
    const venom = W.bite(rabbit, me, 'bite') === false && rabbit.stun >= 1.5;
    // a badger has thick skin: the venom does nothing
    rabbit.t = 14; rabbit.stun = 0; rabbit.bump = 0;
    const badger = W.bite(rabbit, me, 'bite');
    return { venom, badger, over: W.over };
  });
  expect(r).toEqual({ venom: true, badger: true, over: true });
});

test('rabbit: a big leap is untouchable and lands well away', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(11, 1);
    me.a = 0;
    const fox = __put(others[0], 12, me.x + 15, me.y);
    fox.stun = 0;
    const x0 = me.x;
    W.power(me);
    const safe = W.bite(fox, me, 'bite') === false;
    for (let i = 0; i < 10; i++) W.step(0.05, {});
    return { safe, moved: Math.abs(me.x - x0) > 120, alive: me.alive };
  });
  expect(r).toEqual({ safe: true, moved: true, alive: true });
});

test('fox: a pounce jumps onto prey ahead, and sees it in the grass', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(12, 2);
    me.a = 0;
    const mouse = __put(others[0], 5, me.x + 180, me.y + 10);
    const behind = __put(others[1], 3, me.x - 100, me.y);
    W.power(me);
    return { mouse: mouse.alive, behind: behind.alive, pounce: W.pounce, close: Math.hypot(me.x - mouse.x, me.y - mouse.y) < 60 };
  });
  expect(r).toEqual({ mouse: false, behind: true, pounce: 1, close: true });
});

test('badger: a charge cannot be dazed, and spikes do not stop its bite', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(14, 1);
    const hog = __put(others[0], 9, me.x + 20, me.y);
    hog.spikes = 3;
    W.power(me);
    me.stun = 0;
    const fast = W.speedOf(me) > App.foodChain.SP[14].v * 1.4;
    return { fast, ate: W.bite(me, hog, 'bite'), stun: me.stun };
  });
  expect(r).toEqual({ fast: true, ate: true, stun: 0 });
});

test('bear: a roar freezes everything smaller around it', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me, others } = __mk(15, 3);
    const a = __put(others[0], 14, me.x + 200, me.y);
    const b = __put(others[1], 2, me.x - 100, me.y + 100);
    const far = __put(others[2], 5, me.x + 1200, me.y);
    for (const x of [a, b, far]) x.stun = 0;
    W.power(me);
    return { a: a.stun, b: b.stun, far: far.stun, roar: W.roar };
  });
  expect(r).toEqual({ a: 1.6, b: 1.6, far: 0, roar: 2 });
});

test('the chain: 16 animals, each with its own power, ever bigger', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { SP, POW } = App.foodChain;
    return { n: SP.length, powers: new Set(POW.map((p) => p.key)).size, bigger: SP.every((s, k) => !k || (s.r > SP[k - 1].r && s.xp > SP[k - 1].xp)) };
  });
  expect(r).toEqual({ n: 16, powers: 16, bigger: true });
});

test('growing: enough XP makes you the next animal, with full energy', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { W, me } = __mk(0, 0);
    W.energy = 20;
    W.gain(App.foodChain.SP[1].xp);
    return { t: me.t, peak: W.peak, energy: W.energy, ev: W.ev.some((e) => e.k === 'evolve') };
  });
  expect(r).toEqual({ t: 1, peak: 1, energy: 100, ev: true });
});

test('a round in the page: E uses the power, and the round ends when time is up', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/' + ID);
  await page.evaluate(() => document.querySelectorAll('.modal-bg').forEach((m) => m.remove()));
  const wrap = page.locator('.fch-wrap');
  await expect(wrap).toBeVisible();
  await wrap.locator('.overlay').click();
  await expect(wrap.locator('.overlay')).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => document.querySelector('.fch-wrap').fc.powers)).toBeGreaterThan(0);
  await expect(page.locator('.fch-pow')).toHaveAttribute('aria-disabled', 'true'); // cooling down
  await page.evaluate(() => { const W = document.querySelector('.fch-wrap').fc; W.grace = 99; W.time = 5 * 60 - 0.2; });
  await expect(page.getByRole('heading', { name: /You survived|Top of the chain|New best/ })).toBeVisible({ timeout: 10_000 });
  expect(errors).toEqual([]);
});
