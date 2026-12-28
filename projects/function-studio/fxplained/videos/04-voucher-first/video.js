/* 04 · Voucher first or discount first? */
module.exports = {
  id: 4, family: 'base', series: 'Curriculum', title: 'Voucher first or discount first?',
  idea: 'f(g(x)) and g(f(x)) can give different answers: order matters.',
  description: 'A Rp100,000 bag, a Rp10,000 voucher and 20% off. The order you use them changes the price, because a function inside a function depends on order. (Prices are made up. Some shops choose the order for you!)',
  tags: ['composite functions', 'function inside a function', 'order matters', 'discount math', 'shopping math'],
  vo: [
    'Voucher first, or discount first? One of them saves you more money.',
    'A bag costs [[one hundred thousand rupiah|Rp100,000]]. You have a [[ten thousand rupiah|Rp10,000]] voucher and [[20 percent|20%]] off.',
    'Voucher first gives [[ninety thousand|90,000]]. Then [[20 percent|20%]] off: [[seventy two thousand|72,000]].',
    'Discount first gives [[eighty thousand|80,000]]. Then the voucher: [[seventy thousand|70,000]]!',
    'Same two steps. Different order, different price.',
    'In math, this is a function inside a function. [[f of g of x|f(g(x))]] is not always equal to [[g of f of x|g(f(x))]].',
    'Why? [[20 percent|20%]] of a big price is more. So cut the percent while the price is still high.',
    'Order matters, in math and at the cashier.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Which first?', story: 'Two big buttons, a voucher and a discount tag, bounce one after the other. Ori looks left and right.',
      draw(c, s) {
        c.text('Which one {a|first}?', 540, 280, { size: 110, w: 7 }); const a = Math.sin(s.T * 5), L = a > 0;
        c.at(290, 640, { s: 1 + (L ? 0.08 * a : 0) }, () => { c.box(0, 0, 420, 420, { fill: '#3a3212', line: 'y', lw: L ? 12 : 5, r: 44 }); c.ticket(0, -50, 300, { t: '−10,000', rot: -0.08, mark: false }); c.text('Voucher', 0, 130, { size: 68, w: 7 }); });
        c.at(790, 640, { s: 1 + (!L ? -0.08 * a : 0) }, () => { c.box(0, 0, 420, 420, { fill: '#431c33', line: 'r', lw: !L ? 12 : 5, r: 44 }); c.tag(0, -50, 290, { t: '−20%', rot: 0.08, mark: false }); c.text('Discount', 0, 130, { size: 68, w: 7 }); });
        c.ori(540, 1090, 122, { mood: 'think', look: [a * -1.4, -0.7], arm: [L ? 65 : 10, L ? 10 : 65] }); [0.1, 0.75, 1.38, 2.0].forEach((t) => s.sfxAt('tick', t));
      } },
    { vo: [1, 1], name: 'The bag', story: 'The bag with its price tag of Rp100,000. The voucher and the 20% tag fly in below it.', tr: 'wipe',
      draw(c, s) {
        c.bag(540, 520, 460, { rot: Math.sin(s.T * 2) * 0.03 }); c.card('Rp100,000', 540, 830, { size: 104, w: 7, line: 'a', k: s.w(1, 'costs', 0.45, 'back', 'pop') });
        c.ticket(300, 1090, 330, { t: '−10,000', rot: -0.05, k: s.w(1, 'Rp10,000', 0.45, 'back', 'pop') }); c.tag(780, 1090, 330, { t: '−20%', rot: 0.05, k: s.w(1, '20%', 0.45, 'back', 'pop') }); c.text('+', 540, 1090, { size: 100, w: 7, k: s.w(1, '20%', 0.3) });
      } },
    { vo: [2, 4], name: 'Two lanes', story: 'Two lanes run side by side. Left: voucher then discount ends at Rp72,000. Right: discount then voucher ends at Rp70,000 and wins.', tr: 'zoom',
      draw(c, s) {
        const lane = (x, i, ttl, col, a, b, mid, end) => { const on = s.on(i), k0 = s.at(i, 0, 0.35); c.fade(on ? 1 : 0.25, () => { c.box(x, 720, 450, 1000, { fill: '#15183a', line: col, r: 40, lw: on ? 7 : 4 }); }); c.text(ttl, x, 278, { size: 58, w: 7, color: col, k: 1, a: on ? 1 : 0.4 });
          const ks = [k0, a[2], b[2], b[3]]; c.text('100,000', x, 380, { size: 74, w: 7, k: k0 }); c.arrow(x, 430, x, 466, { k: a[2], w: 8, color: 's' }); a[0].call(c, x, 530, 250, { t: a[1], k: a[2] }); c.arrow(x, 592, x, 628, { k: a[2], w: 8, color: 's' }); c.text(mid, x, 692, { size: 80, w: 7, k: a[3] });
          c.arrow(x, 744, x, 780, { k: b[2], w: 8, color: 's' }); b[0].call(c, x, 846, 250, { t: b[1], k: b[2] }); c.arrow(x, 910, x, 946, { k: b[2], w: 8, color: 's' }); if (ks[3] > 0) c.card('Rp' + end, x, 1050, { size: 74, w: 7, k: ks[3], line: col, fill: '#0d0f26', px: 30 }); };
        const T = c.ticket, D = c.tag; lane(290, 2, 'Voucher first', 'y', [T, '−10,000', s.at(2, 0.1, 0.4), s.w(2, '90,000', 0.4, 'back', 'pop')], [D, '−20%', s.w(2, 'then', 0.4), s.w(2, '72,000', 0.4, 'back', 'ding')], '90,000', '72,000');
        lane(790, 3, 'Discount first', 'r', [D, '−20%', s.at(3, 0.1, 0.4), s.w(3, '80,000', 0.4, 'back', 'pop')], [T, '−10,000', s.w(3, 'then', 0.4), s.w(3, '70,000', 0.4, 'back', 'win')], '80,000', '70,000');
        const w = s.w(3, '70,000', 0.5); if (w > 0) { c.crown(948, 990 - 5 * Math.sin(s.T * 5), 92, { k: w, mark: false, rot: 0.35 }); } c.card('Rp2,000 cheaper!', 790, 1170, { size: 48, w: 7, fill: 'g', color: 'd', k: s.at(4, 0.1, 0.4, 'back', 'pop'), px: 26, py: 12 });
      } },
    { vo: [5, 5], name: 'Function inside a function', story: 'A small box g(x) sits inside a bigger box f( ). Then the boxes swap: the two answers are different.', tr: 'wipe',
      draw(c, s) {
        c.head('A function inside a function', 1, { size: 68 }); const nest = (y, o, i, co, ci, k, res) => { if (k <= 0) return; c.at(540, y, { s: s.lerp(0.7, 1, k), a: s.clamp(k * 2) }, () => { c.box(-160, 0, 500, 250, { fill: s.mix(s.C[co], '#0d0f26', 0.68), line: co, r: 40 }); c.text(o, -340, 0, { size: 110, w: 7, color: co }); c.box(-60, 0, 260, 170, { fill: s.mix(s.C[ci], '#0d0f26', 0.6), line: ci, r: 30 }); c.text(i + '(x)', -60, 0, { size: 92, w: 7, color: ci }); c.text(res, 285, 0, { size: 70, w: 7, maxW: 340 }); }); };
        const k1 = s.at(5, 0.15, 0.5, 'back', 'pop'), k2 = s.w(5, 'always', 0.5, 'back', 'pop'); nest(520, 'f', 'g', 'r', 'y', k1, '= 72,000'); nest(960, 'g', 'f', 'y', 'r', k2, '= 70,000'); c.text('≠', 825, 740, { size: 130, w: 7, k: s.w(5, 'not', 0.4, 'back', 'buzz') });
        c.text('{y|g: − 10,000}     {r|f: − 20%}', 540, 1190, { size: 56, w: 6, k: s.at(5, 0.7) });
      } },
    { vo: [6, 6], name: 'Why', story: 'Two bars: 20% of 100,000 is 20,000, but 20% of 90,000 is only 18,000.',
      draw(c, s) {
        c.head('What is {r|20%} worth?', 1); [['of 100,000', 100, '20,000', s.at(6, 0.2, 0.7, 'out')], ['of 90,000', 90, '18,000', s.w(6, 'more', 0.7, 'out')]].forEach(([t, v, r, k], i) => { if (k <= 0) return; const y = 520 + i * 330, w = v * 8.2; c.text(t, 130, y - 110, { size: 60, w: 7, align: 'left', k }); c.x.fillStyle = '#3a4a9c'; c.x.beginPath(); c.x.roundRect(130, y - 60, w * k, 120, 20); c.x.fill(); c.x.fillStyle = '#FF5C72'; c.x.beginPath(); c.x.roundRect(130 + w * k - w * 0.2 * k, y - 60, w * 0.2 * k, 120, 20); c.x.fill(); c.text(`you save {r|${r}}`, 130, y + 112, { size: 64, w: 7, align: 'left', k: s.clamp(k * 3 - 2) }); });
        s.sfx('pop', 6, 0.8); c.card('Percent first!', 540, 1150, { size: 76, w: 7, line: 'g', k: s.w(6, 'cut', 0.45, 'back', 'ding') });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: order matters. Ori cheers next to the bag.', draw(c, s) { c.punch(s, 7, 'Order\n{a|matters}', { size: 170, y: 520, small: 'f(g(x)) ≠ g(f(x))', ss: 78, sy: 800 }); } }
  ]
};
