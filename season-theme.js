/* Season and holiday theme. One file, shared by every site.
   It works out today's date in Arizona and changes the sky, page tints, decorations and message by itself.
   Nothing needs updating by hand each year. Add it to a page with:
     <script src="season-theme.js" data-site="SITE" defer></script>
   SITE is one of the names in SITES below. */
(() => {
'use strict';
const me = document.currentScript, siteId = (me && me.dataset.site) || 'town';

/* ---------- sites: audience, page colors (light, dark), snow or desert, and where the button goes ---------- */
const SITES = {
  azrv:   { a: 'rv',    bg: ['#ffffff', '#1b1129'], link: ['#events', 'See RV events'], bands: ['--mint', '--yel', '--pink'], pale: 1, own: ['rvshow', 'rvday'] },
  nazv:   { a: 'vet',   bg: ['#ffffff', '#0c1a3a'], link: ['#events', 'See veteran events'], bands: ['--sunbg', '--skybg', '--corbg'], snow: 1, own: ['vietnam', 'armed', 'womenvets', 'army', 'coast', 'purple', 'nine11', 'airforce', 'pow', 'navy', 'marines', 'pearl', 'guard', 'space'] },
  lrq:    { a: 'ins',   bg: ['#faf3e8', '#1a1014'], link: ['#quote', 'Request a quote'], own: ['rvshow'] },
  lrl:    { a: 'ins',   bg: ['#faf3e8', '#0b1a1e'], link: ['#quote', 'Request a quote'] },
  lrp:    { a: 'ins',   bg: ['#f6f3ec', '#0e1a17'], link: ['#quote', 'Request a quote'], snow: 1, own: ['rodeo'] },
  lrf:    { a: 'ins',   bg: ['#f6f3ec', '#0e1a17'], link: ['#quote', 'Request a quote'], snow: 1 },
  quartz: { a: 'town',  bg: ['#f9f6fa', '#150f1a'], link: ['#events', 'See local events'], own: ['rvshow'] },
  tucson: { a: 'town',  bg: ['#fff7ec', '#0f1c22'], link: ['#events', 'See local events'], greet: 'the Old Pueblo' },
  cotton: { a: 'town',  bg: ['#f3f7f5', '#0d1816'], link: ['#events', 'See local events'], snow: 1 },
  prescott: { a: 'town', bg: ['#f2f8f4', '#0b1512'], link: ['#events', 'See local events'], snow: 1, own: ['rodeo'] },
  prism:  { a: 'prism', bg: ['#f7f2fc', '#120d26'], link: ['#journey', 'Begin your reflection'], own: ['transday', 'springeq', 'pride', 'sumsol', 'falleq', 'comingout', 'winsol'], skip: ['presidents', 'labor'] }
};
const S = SITES[siteId] || SITES.cotton;

/* ---------- dates: every day is a whole number, counted from 1970 ---------- */
const DAY = 864e5, dn = (y, m, d) => Date.UTC(y, m - 1, d) / DAY, dt = n => new Date(n * DAY), wd = n => dt(n).getUTCDay();
const todayN = () => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number); return dn(y, m, d); };
const nth = (y, m, w, k) => { const f = dn(y, m, 1); return f + (w - wd(f) + 7) % 7 + 7 * (k - 1); };
const last = (y, m, w) => { const e = dn(y, m + 1, 0); return e - (wd(e) - w + 7) % 7; };
const easter = y => { const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, x = h + l - 7 * m + 114; return dn(y, x / 31 | 0, x % 31 + 1); };
/* first day in a range whose date in another calendar matches */
const calDay = (cal, y, from, to, ok) => { try { const f = new Intl.DateTimeFormat('en-US-u-ca-' + cal, { timeZone: 'UTC', month: 'long', day: 'numeric' }); for (let n = dn(y, ...from); n <= dn(y, ...to); n++) if (ok(f.formatToParts(dt(n)))) return n; } catch (e) {} return null; };
const part = (p, t) => (p.find(x => x.type === t) || {}).value || '';
/* official dates first: browsers are a day off in some years, such as 2027 and 2030 */
const LNY = { 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8] };
const lunar = y => LNY[y] ? dn(y, ...LNY[y]) : calDay('chinese', y, [1, 20], [2, 22], p => part(p, 'day') === '1' && !/bis/i.test(part(p, 'month')));
const hanukkah = y => calDay('hebrew', y, [11, 25], [12, 31], p => part(p, 'day') === '25' && /kislev/i.test(part(p, 'month')));
/* the Arizona date when the sun reaches an angle (0 spring, 90 summer, 180 fall, 270 winter) */
const sunLon = n => { const r = Math.PI / 180, d = n - 10957.5, g = (357.529 + .98560028 * d) * r, q = 280.459 + .98564736 * d; return (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g) + 360000) % 360; };
const sunDay = (y, m, deg) => { for (let n = dn(y, m, 17); n < dn(y, m, 26); n++) { const x = (sunLon(n + 1 + 7 / 24) - deg + 540) % 360 - 180; if (x >= 0) return n; } return dn(y, m, 21); };

/* ---------- drawings, each inside a 64 by 64 box centered on 0,0 ---------- */
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i * 360 / n, i)).join('');
const star5 = (r, q = .42) => ring(5, a => { const p = (x, k) => (r * k * Math.sin(x * Math.PI / 180)).toFixed(1) + ' ' + (-r * k * Math.cos(x * Math.PI / 180)).toFixed(1); return p(a, 1) + ' ' + p(a + 36, q) + ' '; });
const M = {
  snow: (c = '#fff') => `<g stroke="${c}" stroke-width="4" stroke-linecap="round" fill="none">${ring(6, a => `<path transform="rotate(${a})" d="M0 0V-26M-8-23 0-15 8-23"/>`)}</g>`,
  star: (c = '#ffd34d') => `<polygon points="${star5(28)}" fill="${c}"/>`,
  spark: (c = '#fff3b8') => `<path d="M0-28Q3-3 28 0 3 3 0 28-3 3-28 0-3-3 0-28z" fill="${c}"/>`,
  heart: (c = '#ff4d79') => `<path d="M0 26C-44-4-22-32 0-12 22-32 44-4 0 26z" fill="${c}"/><path d="M-20-8q2-10 11-9" stroke="#fff" stroke-opacity=".7" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  clover: (c = '#2fae5b') => `<path d="M0 4Q3 20 12 28" stroke="#17733a" stroke-width="5" fill="none" stroke-linecap="round"/>${[-118, 0, 118].map(a => `<path transform="rotate(${a})" d="M0 2C-24-10-16-32 0-20 16-32 24-10 0 2z" fill="${c}"/>`).join('')}<path d="M0 0V-15M0 0 12 7M0 0-12 7" stroke="#17733a" stroke-width="2"/>`,
  egg: (c = '#ff9ecb', d = '#fff') => `<path d="M0-29C16-29 23-4 23 7A23 22 0 0 1-23 7C-23-4-16-29 0-29z" fill="${c}"/><path d="M-22 0 -15-7-7 0 0-7 7 0 15-7 22 0" stroke="${d}" stroke-width="4" fill="none"/><path d="M-21 14H21" stroke="${d}" stroke-width="4"/><g fill="${d}"><circle cy="-17" r="3"/><circle cx="-8" cy="22" r="2.500"/><circle cx="8" cy="22" r="2.500"/></g>`,
  flower: (c = '#ff8fb1', m = '#ffd34d') => `${ring(6, a => `<ellipse transform="rotate(${a})" cy="-17" rx="9" ry="13" fill="${c}"/>`)}<circle r="8" fill="${m}"/>`,
  tulip: (c = '#ff5f7e') => `<path d="M0 30V0M0 22Q-14 20-16 4M0 26Q14 22 17 8" stroke="#2f9150" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-15-26-7-16 0-29 7-16 15-26V-8Q15 5 0 5T-15-8z" fill="${c}"/>`,
  poppy: () => `<path d="M0 4Q-3 18 2 31" stroke="#3b7d3e" stroke-width="4" fill="none"/><path d="M-26-10Q-22-30 0-24 22-30 26-10 24 12 0 10-24 12-26-10z" fill="#d8232f"/><path d="M-24-4Q0-14 24-4 14 10 0 10T-24-4z" fill="#a91522"/><circle cy="-6" r="7" fill="#1c1420"/><circle cy="-6" r="2.500" fill="#e9c94f"/>`,
  goldpoppy: () => `<path d="M0 4Q3 18-2 31" stroke="#3b8d4e" stroke-width="4" fill="none"/><path d="M-22-22Q-8-30 0-22 8-30 22-22 20 8 0 8T-22-22z" fill="#ffa51f"/><path d="M-9-24Q-6-2 0 8 6-2 9-24 0-16-9-24z" fill="#ffc94d"/>`,
  leaf: (c = '#e07a1f') => `<path d="M0-30C22-16 22 8 0 20-22 8-22-16 0-30z" fill="${c}"/><path d="M0-20V31M0-4 10-12M0 6 10-2M0-4-10-12M0 6-10-2" stroke="#5b2a10" stroke-opacity=".55" stroke-width="3" fill="none"/>`,
  maple: (c = '#d8432a') => `<path d="M0-30 6-18 15-22 13-8 29-10 22 2 26 8 9 14 11 21 2 19 3 31H-3L-2 19-11 21-9 14-26 8-22 2-29-10-13-8-15-22-6-18z" fill="${c}"/><path d="M0 24V-14M0 10 14 0M0 10-14 0" stroke="#fff" stroke-opacity=".35" stroke-width="2.500"/>`,
  pumpkin: () => `<path d="M-3-16Q-6-28 6-30L8-25Q2-24 4-15z" fill="#3f7d35"/><ellipse cy="6" rx="29" ry="22" fill="#e8650f"/><ellipse cy="6" rx="19" ry="22" fill="#f57c1c"/><ellipse cy="6" rx="8" ry="22" fill="#ff9838"/>`,
  jack: () => M.pumpkin() + `<path d="M-17 0-9-9-4 1zM17 0 9-9 4 1zM-19 9Q0 15 19 9 14 24 0 24T-19 9z" fill="#ffe36b"/><path d="M-7 11v5h6v-4zM7 23v-5H1v5z" fill="#e8650f"/>`,
  bat: () => `<path d="M0-6-4-15-7-7Q-18-20-31-12-22-8-22 4-14-2-9 6-4 4 0 14 4 4 9 6 14-2 22 4 22-8 31-12 18-20 7-7L4-15z" fill="#1a0f2b"/><circle cx="-3" cy="-4" r="1.600" fill="#ffd34d"/><circle cx="3" cy="-4" r="1.600" fill="#ffd34d"/>`,
  ghost: () => `<path d="M-20 28V-6A20 22 0 0 1 20-6V28L13 21 6 28 0 21-6 28-13 21z" fill="#fbf8ff"/><ellipse cx="-7" cy="-7" rx="3.500" ry="5" fill="#2a1740"/><ellipse cx="7" cy="-7" rx="3.500" ry="5" fill="#2a1740"/><ellipse cy="5" rx="4" ry="5" fill="#2a1740"/>`,
  gift: (c = '#d8232f', r = '#ffe08a') => `<path d="M-24-6H24V28H-24z" fill="${c}"/><path d="M-28-14H28V-4H-28z" fill="${c}"/><path d="M-28-6H28V-4H-28z" fill="#000" opacity=".18"/><path d="M-5-14H5V28H-5z" fill="${r}"/><path d="M0-14Q-22-34-17-18-14-12 0-14 14-12 17-18 22-34 0-14z" fill="none" stroke="${r}" stroke-width="5"/>`,
  tree: () => `<path d="M-4 20H4V31H-4z" fill="#7a4326"/><path d="M0-28 14-9H8L20 6H12L26 22H-26L-12 6H-20L-8-9H-14z" fill="#1f8a4c"/><path d="M0-28 14-9H8L20 6H12L26 22H0z" fill="#14693a"/><polygon transform="translate(0-26) scale(.3)" points="${star5(28)}" fill="#ffd34d"/><g><circle cx="-5" cy="-7" r="3" fill="#ff5b5b"/><circle cx="7" cy="2" r="3" fill="#ffd34d"/><circle cx="-9" cy="13" r="3" fill="#6fd3ff"/><circle cx="9" cy="16" r="3" fill="#ff8fd0"/></g>`,
  cactus: () => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M0 28V-20M0 12H-17V-6M0 4H16V-12" stroke="#1d7d52" stroke-width="12"/><path d="M-2 26V-20" stroke="#4fb582" stroke-width="2.500"/></g>`,
  xcactus: () => M.cactus() + `<g><circle cx="0" cy="-25" r="4" fill="#ffd34d"/><circle cx="-17" cy="-10" r="4" fill="#ff5b5b"/><circle cx="16" cy="-16" r="4" fill="#6fd3ff"/><circle cx="0" cy="2" r="3.500" fill="#ff8fd0"/><circle cx="-9" cy="12" r="3.500" fill="#ffd34d"/><circle cx="9" cy="4" r="3.500" fill="#ff5b5b"/><circle cy="18" r="3.500" fill="#6fd3ff"/></g>`,
  bloom: () => M.cactus() + `<g transform="translate(0-24) scale(.34)">${M.flower('#ff6fa8')}</g><g transform="translate(-17-9) scale(.28)">${M.flower('#ffb23d')}</g><g transform="translate(16-15) scale(.28)">${M.flower('#ff6fa8')}</g>`,
  lumi: () => `<circle r="30" fill="#ffc34d" opacity=".25"/><path d="M-15-16H15L18 26H-18z" fill="#e9a94c"/><path d="M-15-16H15V-9H-15z" fill="#f7c877"/><path d="M0-6Q12 8 5 17H-5Q-11 8 0-6z" fill="#fff3b8"/>`,
  lantern: () => `<path d="M0-31V-22M0 20V31" stroke="#ffd34d" stroke-width="3"/><ellipse rx="24" ry="19" fill="#e0262f"/><ellipse rx="13" ry="19" fill="#f4474a"/><path d="M-12-22H12V-16H-12zM-12 16H12V22H-12z" fill="#ffd34d"/>`,
  marigold: (c = '#ff9a1f') => `${ring(10, a => `<circle transform="rotate(${a})" cy="-19" r="8" fill="${c}"/>`)}${ring(7, a => `<circle transform="rotate(${a})" cy="-10" r="7" fill="#ffb63d"/>`)}<circle r="6" fill="#e0671a"/>`,
  candle: (c = '#6fb7ff') => `<path d="M-7-6H7V29H-7z" fill="${c}"/><path d="M-7 4 7-4M-7 16 7 8M-7 28 7 20" stroke="#fff" stroke-width="3" opacity=".6"/><path d="M0-31Q11-16 0-9-11-16 0-31z" fill="#ffb52e"/><path d="M0-22Q5-15 0-11-5-15 0-22z" fill="#fff3b8"/>`,
  sun: () => `<g stroke="#ffb52e" stroke-width="5" stroke-linecap="round">${ring(8, a => `<path transform="rotate(${a})" d="M0-22V-29"/>`)}</g><circle r="16" fill="#ffd34d"/>`,
  pop: (c = '#ff5b8a', d = '#ffb52e') => `<path d="M-4 16H4V31H-4z" fill="#e0b985"/><path d="M-15 18V-14A15 16 0 0 1 15-14V18z" fill="${c}"/><path d="M-15-4H15V7H-15z" fill="${d}"/><path d="M-8-14V10" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>`,
  drop: (c = '#a6dcff') => `<path d="M0-26Q16 0 0 16-16 0 0-26z" fill="${c}"/>`,
  cloud: () => `<path d="M-20 10A11 11 0 0 1-18-12 15 15 0 0 1 9-16 12 12 0 0 1 22 10z" fill="#dfe8f7"/><path d="M3 6-9 20H-1L-6 31 9 16H1L7 6z" fill="#ffd34d"/>`,
  balloon: (c = '#ff5b8a') => `<path d="M0 14Q-5 22 1 31" stroke="#fff" stroke-opacity=".7" stroke-width="2" fill="none"/><ellipse cy="-8" rx="18" ry="22" fill="${c}"/><path d="M-4 14H4L0 9z" fill="${c}"/><path d="M-9-12Q-8-21-1-23" stroke="#fff" stroke-opacity=".7" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  hat: () => `<path d="M0-28 18 24H-18z" fill="#7b4dff"/><path d="M-6-11 7-7M-11 4 12 10M-16 18 9 24" stroke="#ffd34d" stroke-width="5"/><circle cy="-28" r="5" fill="#ff5b8a"/><path d="M-20 26H20" stroke="#ff5b8a" stroke-width="6" stroke-linecap="round"/>`,
  cowboy: (c = '#a8672f') => `<path d="M-31 8Q-24-2-15 6L-11-17Q-6-24 0-18 6-24 11-17L15 6Q24-2 31 8 18 21 0 20T-31 8z" fill="${c}"/><path d="M-14 0Q0 6 14 0L15 7Q0 13-15 7z" fill="#5a2a12"/>`,
  horseshoe: () => `<path d="M-15 24Q-28-24 0-24T15 24" stroke="#c9d3e6" stroke-width="10" fill="none" stroke-linecap="round"/><g fill="#5c6b88"><circle cx="-19" r="2"/><circle cx="19" r="2"/><circle cx="-12" cy="-16" r="2"/><circle cx="12" cy="-16" r="2"/></g>`,
  rv: (c = '#ff6f61') => `<path d="M-30 14V-12Q-30-17-25-17H16Q21-17 23-12L29 1Q31 3 31 7V14z" fill="#fff"/><path d="M-30 4H31V9H-30z" fill="${c}"/><path d="M8-11H18L23 0H8z" fill="#7fd2e6"/><path d="M-24-11H-12V0H-24zM-7-11H3V0H-7z" fill="#ffd76b"/><g fill="#2b1a3d"><circle cx="-17" cy="15" r="7"/><circle cx="18" cy="15" r="7"/></g><g fill="#fff"><circle cx="-17" cy="15" r="2.500"/><circle cx="18" cy="15" r="2.500"/></g>`,
  flag: () => `<path d="M-19-28V31" stroke="#c9a25c" stroke-width="4" stroke-linecap="round"/><path d="M-17-26H27V2H-17z" fill="#fff"/><path d="M-17-24H27M-17-16H27M-17-8H27M-17 0H27" stroke="#d3202f" stroke-width="4"/><path d="M-17-26H3V-10H-17z" fill="#123a8c"/><g fill="#fff"><circle cx="-12" cy="-22" r="1.500"/><circle cx="-6" cy="-22" r="1.500"/><circle cx="-1" cy="-22" r="1.500"/><circle cx="-9" cy="-18" r="1.500"/><circle cx="-3" cy="-18" r="1.500"/><circle cx="-12" cy="-14" r="1.500"/><circle cx="-6" cy="-14" r="1.500"/><circle cx="-1" cy="-14" r="1.500"/></g>`,
  butterfly: (c = '#ff9a3d', d = '#ffd34d') => `<path d="M0-4Q-10-30-27-22T-3 4Q-24 6-18 20T0 6 18 20 3 4Q34-4 27-22T0-4z" fill="${c}"/><circle cx="-15" cy="-12" r="5" fill="${d}"/><circle cx="15" cy="-12" r="5" fill="${d}"/><path d="M0-10V14M0-10-6-20M0-10 6-20" stroke="#33203f" stroke-width="3.500" stroke-linecap="round" fill="none"/>`,
  earth: () => `<circle r="26" fill="#2f8fd8"/><path d="M-22-13Q-8-28 4-22-2-12-10-8-6 2-14 6-24 0-22-13zM4-6Q20-14 25-5 24 14 12 20 4 12 8 4z" fill="#46b45c"/>`,
  sprout: () => `<path d="M0 30V-4" stroke="#2f8a47" stroke-width="5" stroke-linecap="round"/><path d="M0 0Q-28 0-27-22-2-24 0 0zM0-6Q2-30 27-28 26-6 0-6z" fill="#4cc168"/>`,
  crystal: (c = '#b48cff') => `<path d="M0-30 15-10 9 28H-9L-15-10z" fill="${c}"/><path d="M0-30 15-10H-15zM0-10 9 28H0z" fill="#fff" opacity=".35"/>`,
  moon: () => `<path d="M10-26A27 27 0 1 0 24 14 22 22 0 0 1 10-26z" fill="#ffe9a8"/>`,
  rainbow: () => `<g fill="none" stroke-width="5">${['#ff5b5b', '#ff9d3d', '#ffe04d', '#4cc168', '#4a90f0', '#9a5cf0'].map((c, i) => `<path d="M${-28 + i * 4.500} 16A${28 - i * 4.500} ${28 - i * 4.500} 0 0 1 ${28 - i * 4.500} 16" stroke="${c}"/>`).join('')}</g><g fill="#fff"><circle cx="-20" cy="17" r="9"/><circle cx="-10" cy="19" r="7"/><circle cx="20" cy="17" r="9"/><circle cx="10" cy="19" r="7"/></g>`,
  pie: () => `<path d="M-28 4H28L20 22H-20z" fill="#c9cfdd"/><path d="M-30 4Q-26-18 0-18T30 4z" fill="#d98a3a"/><path d="M-9-8-5-1M0-11V-2M9-8 5-1" stroke="#7a3d14" stroke-width="4" stroke-linecap="round"/>`,
  dove: () => `<path d="M-30-2Q-14-2-8 4-14-20 6-28 6-10 14-6 20-14 28-8L22-4Q22 18 0 18-14 18-20 8-26 6-30-2z" fill="#fff"/><circle cx="20" cy="-8" r="1.700" fill="#33415c"/>`,
  tie: (c = '#2f6fd0') => `<path d="M-9-28H9L5-16H-5z" fill="${c}"/><path d="M-5-14H5L13 16 0 30-13 16z" fill="${c}"/><path d="M-8-1 8 7M-11 12 9 22" stroke="#fff" stroke-opacity=".6" stroke-width="4"/>`,
  bulb: (c = '#ff5b5b') => `<path d="M-6-26H6V-16H-6z" fill="#2d5a3d"/><path d="M-7-16H7Q20 6 0 26-20 6-7-16z" fill="${c}"/><path d="M-7-4Q-9 6-4 13" stroke="#fff" stroke-opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  burst: (c = '#ffd34d', d = '#fff') => `<g stroke="${c}" stroke-width="2.200" stroke-linecap="round">${ring(12, a => `<path transform="rotate(${a})" d="M0-9V-23"/><circle transform="rotate(${a})" cy="-28" r="1.300" fill="${c}"/>`)}</g><g stroke="${d}" stroke-width="1.500" stroke-linecap="round">${ring(12, a => `<path transform="rotate(${a + 15})" d="M0-8V-15"/>`)}</g>`
};
const svg = (inner, x = '') => `<svg viewBox="-32 -32 64 64" aria-hidden="true" focusable="false" ${x}>${inner}</svg>`;
const uri = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

/* ---------- looks: c = bright accents, sky = top, middle, horizon (always dark enough for white text) ----------
   p = drifting pieces, how = how they move, g = what hangs from the garland, row = what stands along the bottom */
const L = {
  winter:   { c: ['#4aa3e8', '#8fd8ff', '#b9a4ff', '#ffd98a'], sky: ['#0b2350', '#1f4f8f', '#3a72a8'], p: ['snow'], how: 'fall', g: ['bulb', ['#8fd8ff', '#ffffff', '#b9a4ff']], row: ['tree0', 'tree0'] },
  desertwinter: { c: ['#ff8a5c', '#ffc65c', '#8f7bff', '#5cc9d6'], sky: ['#1d1a55', '#4c2c7c', '#a8456a'], p: ['spark', 'star'], how: 'twinkle', g: ['bulb', ['#ffd34d', '#ff8a5c', '#7fe0d3']], row: ['cactus', 'lumi'] },
  spring:   { c: ['#ff86b0', '#ffc94d', '#6cc96b', '#7cc4ff'], sky: ['#0b4a86', '#20759a', '#2a7d72'], p: ['butterfly', 'flower'], how: 'float', g: ['flower', ['#ff86b0', '#ffc94d', '#b58cff']], row: ['goldpoppy', 'bloom', 'tulip'] },
  summer:   { c: ['#ffb52e', '#ff6b57', '#2cc4c4', '#ff8fd0'], sky: ['#0a4f9c', '#0f7aa6', '#b8543a'], p: ['sun', 'pop'], how: 'float', g: ['flagt', ['#ffb52e', '#ff6b57', '#2cc4c4', '#ff8fd0']], row: ['cactus', 'pop', 'sun'] },
  monsoon:  { c: ['#6c8cff', '#ff8a4c', '#35c0b0', '#c08cff'], sky: ['#1a2350', '#3f3a7a', '#a84f4a'], p: ['drop'], how: 'rain', g: ['cloud', ['#fff']], row: ['bloom', 'cactus'] },
  fall:     { c: ['#e8772e', '#f2b632', '#c63f2f', '#7f9a3b'], sky: ['#3b1c3f', '#7c2f3c', '#b04f22'], p: ['leaf', 'maple'], how: 'fall', g: ['maple', ['#e8772e', '#f2b632', '#d8432a']], row: ['pumpkin', 'maple'] },
  newyear:  { c: ['#ffcf4a', '#ff5fa2', '#5ec8ff', '#9d7bff'], sky: ['#120b3c', '#33207a', '#7a2f8c'], p: ['burst'], how: 'burst', g: ['flagt', ['#ffcf4a', '#ff5fa2', '#5ec8ff', '#9d7bff']], row: ['hat', 'balloon'] },
  dignity:  { c: ['#4a86d8', '#d9a63a', '#5aa58a', '#a07bd0'], sky: ['#152a4f', '#27507e', '#6b5b86'], p: ['dove', 'spark'], how: 'float', g: ['starg', ['#ffd98a', '#ffffff']], row: [] },
  lunar:    { c: ['#e8353b', '#ffb92e', '#ff7f50', '#d04b8a'], sky: ['#4a0a1c', '#8c1525', '#b03a1d'], p: ['spark', 'burst'], how: 'burst', g: ['lantern', ['#fff']], row: ['lantern'] },
  love:     { c: ['#ff5b8a', '#ff9bb8', '#e23b5f', '#ffc3a0'], sky: ['#5a1040', '#a32256', '#b8395a'], p: ['heart'], how: 'rise', g: ['heart', ['#ff5b8a', '#ffb3c9', '#ff3d5e']], row: ['heart', 'tulip'] },
  flag:     { c: ['#3c78d8', '#e34a50', '#8fb8f0', '#ffcf4a'], sky: ['#0c2560', '#1c4796', '#7d3558'], p: ['star'], how: 'twinkle', g: ['flagt', ['#d3202f', '#ffffff', '#2456b8']], row: ['flag', 'star'] },
  fourth:   { c: ['#3c78d8', '#ff4d55', '#ffcf4a', '#8fd0ff'], sky: ['#08133f', '#16317c', '#8a2342'], p: ['burst'], how: 'burst', g: ['flagt', ['#d3202f', '#ffffff', '#2456b8']], row: ['flag'] },
  remember: { c: ['#c04a52', '#4a74b8', '#b89a5c', '#7a9a80'], sky: ['#14244a', '#274675', '#6d3a4c'], p: ['star'], how: 'twinkle', g: ['starg', ['#ffffff', '#ffd98a']], row: ['poppy', 'flag', 'poppy'] },
  green:    { c: ['#37b86a', '#ffc93d', '#8fd45a', '#ff9d3d'], sky: ['#073d2b', '#0f6640', '#3a7a2c'], p: ['clover'], how: 'fall', g: ['clover', ['#37c06a', '#7bd96f', '#2aa35a']], row: ['clover', 'rainbow'] },
  easter:   { c: ['#ff9ecb', '#ffe07a', '#9ddcff', '#a6e3a0'], sky: ['#3c3a8c', '#7a4a9c', '#a8527e'], p: ['butterfly', 'flower'], how: 'float', g: ['egg', ['#ff9ecb', '#ffe07a', '#9ddcff', '#b5e8a8']], row: ['egg', 'tulip', 'egg'] },
  earth:    { c: ['#4cc168', '#4aa3e8', '#ffd34d', '#8fd45a'], sky: ['#063f54', '#0d6a66', '#2f7a3a'], p: ['sprout', 'butterfly'], how: 'float', g: ['leaf', ['#4cc168', '#8fd45a', '#2fa36b']], row: ['sprout', 'earth', 'sprout'] },
  fiesta:   { c: ['#ff4f81', '#ffb52e', '#21b59b', '#7d5cff'], sky: ['#4a1266', '#a01f5c', '#b84a1c'], p: ['flower', 'spark'], how: 'float', g: ['papel', ['#ff4f81', '#ffb52e', '#21b59b', '#7d5cff', '#ff7a2f']], row: ['bloom', 'marigold'] },
  mom:      { c: ['#ff8fb8', '#c39bff', '#ffd08a', '#8fd6a8'], sky: ['#5a2370', '#9c3a80', '#b84a68'], p: ['flower', 'heart'], how: 'float', g: ['flower', ['#ff8fb8', '#ffd08a', '#c39bff']], row: ['tulip', 'flower', 'tulip'] },
  dad:      { c: ['#3f8fd8', '#ffb23d', '#4bb59a', '#e8694a'], sky: ['#0c3057', '#1d5d86', '#8a5230'], p: ['star', 'tie'], how: 'float', g: ['flagt', ['#3f8fd8', '#ffb23d', '#4bb59a']], row: ['cowboy', 'tie'] },
  june19:   { c: ['#e0313a', '#2f9e55', '#ffc93d', '#3c6fd0'], sky: ['#2a1030', '#8c1d2f', '#a5521a'], p: ['star', 'spark'], how: 'twinkle', g: ['flagt', ['#e0313a', '#2f9e55', '#ffc93d', '#ffffff']], row: ['star'] },
  labor:    { c: ['#ff9d3d', '#3c78d8', '#e34a50', '#4bb59a'], sky: ['#12306c', '#2a5c9c', '#a0522a'], p: ['star', 'balloon'], how: 'float', g: ['flagt', ['#e34a50', '#ffffff', '#3c78d8', '#ff9d3d']], row: ['pie', 'cactus'] },
  spooky:   { c: ['#ff8420', '#8f5bff', '#5fc24c', '#ffd34d'], sky: ['#160a2e', '#40196a', '#a8440f'], p: ['bat', 'ghost'], how: 'fly', g: ['jack', ['#fff']], row: ['jack', 'pumpkin', 'jack'] },
  muertos:  { c: ['#ff9a1f', '#e8348c', '#7d4cff', '#1fb5a8'], sky: ['#2c0d4a', '#7a1a68', '#b0481a'], p: ['marigold', 'spark'], how: 'float', g: ['papel', ['#e8348c', '#ff9a1f', '#1fb5a8', '#7d4cff', '#ffd34d']], row: ['marigold', 'candle', 'marigold'] },
  thanks:   { c: ['#e0762a', '#f0b03a', '#a8412e', '#8a9a45'], sky: ['#40201c', '#83391f', '#a8601c'], p: ['leaf', 'maple'], how: 'fall', g: ['leaf', ['#e0762a', '#f0b03a', '#c4452e']], row: ['pumpkin', 'pie', 'pumpkin'] },
  hanukkah: { c: ['#4a90e8', '#ffd98a', '#9cc8ff', '#b9a4ff'], sky: ['#0a1f55', '#1d489c', '#4a6ab0'], p: ['spark'], how: 'twinkle', g: ['starg', ['#ffffff', '#ffd98a', '#9cc8ff']], row: ['candle', 'candle'] },
  xmas:     { c: ['#e23a44', '#2fa860', '#ffd05a', '#6fc6ff'], sky: ['#0c2340', '#154a4c', '#7a2432'], p: ['snow'], how: 'fall', g: ['bulb', ['#ff4d4d', '#ffd34d', '#45c96b', '#5bb8ff', '#ff86d0']], row: ['tree', 'gift', 'gift2', 'tree'] },
  rodeo:    { c: ['#d9822b', '#c0392f', '#f2c14e', '#3f7fae'], sky: ['#3c1a24', '#8a3425', '#b0601c'], p: ['horseshoe', 'star'], how: 'float', g: ['bandana', ['#c0392f', '#2f6fae', '#f2c14e']], row: ['cowboy', 'horseshoe', 'cowboy'] },
  rvshow:   { c: ['#ff6f61', '#ffc928', '#19c2b2', '#a77bff'], sky: ['#2f1a5e', '#80306e', '#b04c3a'], p: ['star', 'crystal'], how: 'twinkle', g: ['flagt', ['#ff6f61', '#ffc928', '#19c2b2', '#a77bff']], row: ['rv', 'cactus', 'rv2'] },
  pride:    { c: ['#ff5b6e', '#ffb52e', '#38b86c', '#6a6cff'], sky: ['#3a1a7a', '#8a2a86', '#b8405a'], p: ['heart', 'rainbow'], how: 'rise', g: ['flagt', ['#f0424f', '#ff9d3d', '#ffe04d', '#3fb865', '#4a80f0', '#9a5cf0']], row: ['rainbow', 'heart'] },
  trans:    { c: ['#5bcefa', '#f5a9b8', '#a9dcff', '#ffd2dc'], sky: ['#24407c', '#5c4f92', '#a04e78'], p: ['butterfly', 'spark'], how: 'float', g: ['flagt', ['#5bcefa', '#f5a9b8', '#ffffff']], row: [] },
  sunpath:  { c: ['#ffb52e', '#ff7f6b', '#ffd98a', '#c08cff'], sky: ['#4a1a6a', '#a0355c', '#b8541c'], p: ['sun', 'spark'], how: 'float', g: ['starg', ['#ffd34d', '#ff9d6b']], row: [] },
  moonpath: { c: ['#8f7bff', '#5cc9d6', '#ffe9a8', '#ff9ecb'], sky: ['#0e0b38', '#2c2a72', '#5a3a86'], p: ['moon', 'spark', 'snow'], how: 'twinkle', g: ['starg', ['#ffe9a8', '#c9bcff']], row: [] }
};

/* ---------- holidays: on(year) gives the date. lead = days early the look starts, len = days it lasts, tail = days it lingers ---------- */
const FD = (m, d) => y => dn(y, m, d), only = (yr, m, d) => y => y === yr ? dn(y, m, d) : null;
const H = {
  newyear:    { n: "New Year's Day", on: FD(1, 1), lead: 7, tail: 2, look: 'newyear', hi: 'Happy New Year' },
  mlk:        { n: 'Martin Luther King Jr. Day', on: y => nth(y, 1, 1, 3), lead: 3, look: 'dignity', calm: 1 },
  lunar:      { n: 'Lunar New Year', on: lunar, lead: 4, tail: 1, look: 'lunar', hi: 'Happy Lunar New Year' },
  valentine:  { n: "Valentine's Day", on: FD(2, 14), lead: 12, look: 'love', hi: "Happy Valentine's Day" },
  presidents: { n: "Presidents' Day", on: y => nth(y, 2, 1, 3), lead: 3, look: 'flag' },
  patrick:    { n: "St. Patrick's Day", on: FD(3, 17), lead: 11, look: 'green', hi: "Happy St. Patrick's Day" },
  easter:     { n: 'Easter', on: easter, lead: 12, look: 'easter', hi: 'Happy Easter' },
  earthday:   { n: 'Earth Day', on: FD(4, 22), lead: 5, look: 'earth', hi: 'Happy Earth Day' },
  cinco:      { n: 'Cinco de Mayo', on: FD(5, 5), lead: 6, look: 'fiesta', hi: 'Feliz Cinco de Mayo' },
  mother:     { n: "Mother's Day", on: y => nth(y, 5, 0, 2), lead: 4, look: 'mom', hi: "Happy Mother's Day" },
  memorial:   { n: 'Memorial Day', on: y => last(y, 5, 1), lead: 9, look: 'remember', calm: 1 },
  juneteenth: { n: 'Juneteenth', on: FD(6, 19), lead: 4, look: 'june19', hi: 'Happy Juneteenth' },
  father:     { n: "Father's Day", on: y => nth(y, 6, 0, 3), lead: 5, look: 'dad', hi: "Happy Father's Day" },
  july4:      { n: 'Independence Day', on: FD(7, 4), lead: 12, tail: 1, look: 'fourth', hi: 'Happy Fourth of July' },
  labor:      { n: 'Labor Day', on: y => nth(y, 9, 1, 1), lead: 7, look: 'labor', hi: 'Happy Labor Day' },
  halloween:  { n: 'Halloween', on: FD(10, 31), lead: 24, look: 'spooky', hi: 'Happy Halloween' },
  muertos:    { n: 'Día de los Muertos', on: FD(11, 1), lead: 0, len: 2, look: 'muertos' },
  veterans:   { n: 'Veterans Day', on: FD(11, 11), lead: 8, look: 'flag', calm: 1, thanks: 1 },
  thanks:     { n: 'Thanksgiving', on: y => nth(y, 11, 4, 4), lead: 14, look: 'thanks', hi: 'Happy Thanksgiving' },
  hanukkah:   { n: 'Hanukkah', on: y => { const n = hanukkah(y); return n == null ? n : n - 1; /* starts at sundown the evening before */ }, lead: 1, len: 9, look: 'hanukkah', hi: 'Happy Hanukkah' },
  xmas:       { n: 'Christmas', on: FD(12, 25), lead: 29, look: 'xmas', hi: 'Merry Christmas' },
  /* only on the sites that list them in "own" */
  rvshow:     { n: 'the big Quartzsite RV show', on: only(2027, 1, 15), lead: 12, len: 9, look: 'rvshow', hi: 'It’s RV show time' },
  rvday:      { n: 'Go RVing Day', on: y => nth(y, 6, 6, 2), lead: 6, look: 'summer', hi: 'Happy Go RVing Day' },
  rodeo:      { n: "the World's Oldest Rodeo", on: only(2027, 6, 28), lead: 8, len: 7, look: 'rodeo', hi: 'It’s rodeo week' },
  vietnam:    { n: 'Vietnam War Veterans Day', on: FD(3, 29), lead: 2, look: 'remember', calm: 1, thanks: 1 },
  armed:      { n: 'Armed Forces Day', on: y => nth(y, 5, 6, 3), lead: 4, look: 'flag', hi: 'Happy Armed Forces Day' },
  womenvets:  { n: 'Women Veterans Day', on: FD(6, 12), lead: 2, look: 'flag', hi: 'Here’s to women veterans' },
  army:       { n: 'the Army birthday and Flag Day', on: FD(6, 14), lead: 1, look: 'flag', hi: 'Happy birthday, Army' },
  coast:      { n: 'the Coast Guard birthday', on: FD(8, 4), lead: 2, look: 'flag', hi: 'Happy birthday, Coast Guard' },
  purple:     { n: 'Purple Heart Day', on: FD(8, 7), lead: 1, look: 'dignity', calm: 1 },
  nine11:     { n: 'Patriot Day', on: FD(9, 11), lead: 2, look: 'remember', calm: 1 },
  airforce:   { n: 'the Air Force birthday', on: FD(9, 18), lead: 2, look: 'flag', hi: 'Happy birthday, Air Force' },
  pow:        { n: 'POW/MIA Recognition Day', on: y => nth(y, 9, 5, 3), lead: 2, look: 'remember', calm: 1 },
  navy:       { n: 'the Navy birthday', on: FD(10, 13), lead: 1, look: 'flag', hi: 'Happy birthday, Navy' },
  marines:    { n: 'the Marine Corps birthday', on: FD(11, 10), lead: 1, look: 'flag', hi: 'Happy birthday, Marines' },
  pearl:      { n: 'Pearl Harbor Remembrance Day', on: FD(12, 7), lead: 1, look: 'remember', calm: 1 },
  guard:      { n: 'the National Guard birthday', on: FD(12, 13), lead: 0, look: 'flag', hi: 'Happy birthday, National Guard' },
  space:      { n: 'the Space Force birthday', on: FD(12, 20), lead: 0, look: 'flag', hi: 'Happy birthday, Space Force' },
  transday:   { n: 'Transgender Day of Visibility', on: FD(3, 31), lead: 2, look: 'trans' },
  springeq:   { n: 'the spring equinox', on: y => sunDay(y, 3, 0), lead: 3, look: 'spring', hi: 'Happy first day of spring' },
  pride:      { n: 'Pride Month', on: FD(6, 1), lead: 4, len: 30, look: 'pride', hi: 'Happy Pride' },
  sumsol:     { n: 'the summer solstice', on: y => sunDay(y, 6, 90), lead: 0, look: 'sunpath', hi: 'Happy solstice' },
  falleq:     { n: 'the fall equinox', on: y => sunDay(y, 9, 180), lead: 3, look: 'fall', hi: 'Happy first day of fall' },
  comingout:  { n: 'National Coming Out Day', on: FD(10, 11), lead: 3, look: 'pride', hi: 'Happy Coming Out Day' },
  winsol:     { n: 'the winter solstice', on: y => sunDay(y, 12, 270), lead: 2, look: 'moonpath', hi: 'Happy solstice' }
};
const OWN = new Set(Object.values(SITES).flatMap(s => s.own || []));
const mine = Object.keys(H).filter(k => (!OWN.has(k) || (S.own || []).includes(k)) && !(S.skip || []).includes(k));

/* ---------- what each audience reads ---------- */
const T = {
  rv: {
    winter: ['Snowbird season is rolling', 'Cool days, big campfires and the best camping weather of the year. Pack a heated hose for cold nights.'],
    spring: ['Wildflower season is here', 'Pull over for the poppies, open the windows, and watch the wind before you tow.'],
    summer: ['Time to chase the shade', 'Head uphill to the pines, travel early and check your tires and cooler before the heat builds.'],
    monsoon: ['Monsoon season is here', 'Roll in the awning before you leave camp, check your tie-downs and never drive into a flooded wash.'],
    fall: ['Golden roads ahead', 'Aspens up high, perfect evenings down low, and long-term camping opens at La Posa.'],
    newyear: 'New year, new miles. January fills the desert with rallies and rock shows.', mlk: 'A day for service. Offer a neighbor in your park a hand.',
    lunar: 'Wishing every rig and porch good fortune on the road ahead.', valentine: "Dinner for two with a desert sunset costs nothing. It's Arizona's birthday too: statehood came on February 14, 1912.",
    presidents: 'A long weekend made for a short trip. Book your site early.', patrick: "Lucky is the camper who finds a level site. Check the wind before you go.",
    easter: 'Hide the eggs around the rig, then share a potluck with the park.', earthday: 'Leave camp cleaner than you found it. Pack out every scrap.',
    cinco: 'String up the lights, warm the tortillas and invite the neighbors over.', mother: 'Take Mom somewhere with a view, or fix her favorite porch chair.',
    memorial: 'We remember those who gave their lives. Fly your flag at half-staff until noon, then raise it.', juneteenth: 'Celebrating freedom, family and good food outdoors.',
    father: 'Give Dad the day off from backing in the trailer.', july4: 'Fire rules can be strict in July. Check for restrictions, and keep pets inside when the sky lights up.',
    labor: "Summer's last big weekend. Leave early and check your tires cold.", halloween: 'Decorate the rig, light up the porch and leave a bowl of treats on the steps.',
    muertos: 'Marigolds, candles and stories for the people we carry with us.', veterans: 'Thank you to every veteran on the road and in the park next door.',
    thanks: 'Small oven, big table. Park potlucks make the best Thanksgivings.', hanukkah: 'Eight nights of light, wherever you’re parked.',
    xmas: 'Lights on the awning, a wreath on the grille and cocoa by the fire.', rvshow: 'The Big Tent runs January 15 to 23, 2027. Fill your water and fuel before you reach town.', rvday: 'Get out there, even if it’s just one night down the road.'
  },
  vet: {
    winter: ['Winter in the high country', 'Coffee is hot at posts across northern Arizona. Check on a buddy who lives alone.'],
    spring: ['Spring is on the march', 'Golf rounds, 5Ks and parades are filling the calendar. Bring a friend.'],
    summer: ['Summer, reporting for duty', 'Rodeos, car shows and cool pines. Drink water like your sergeant is watching.'],
    monsoon: ['Monsoon season is here', "Watch the sky, skip flooded roads and sit with a buddy who doesn't love thunder."],
    fall: ['Fall colors, presented', 'Aspens turn gold on the Peaks, and the season of thanks is close.'],
    newyear: 'Fresh year, same brotherhood and sisterhood. Fireworks can be hard on some vets, so check in.', mlk: 'A national day of service. You know how to serve.',
    lunar: 'Good fortune to every veteran and family celebrating.', valentine: 'Send some love to a veteran in a hospital or care home this week.',
    presidents: 'Honoring the office, and everyone who served under it.', patrick: 'May the road rise to meet you, and may the coffee be strong.',
    easter: 'Wishing military families everywhere a bright spring morning.', earthday: 'Your free Military Pass opens the national parks. Go enjoy one.',
    cinco: 'Good food, good music and good company.', mother: 'To every mom who served, and every mom who waited.',
    memorial: 'We remember the men and women who died in service. Join a ceremony near you, and pause at 3 pm.', juneteenth: 'Soldiers carried the news of freedom to Texas in 1865. We celebrate it still.',
    father: 'To the dads who served, and the dads who kept things running at home.', july4: 'Celebrate loud, and be kind: ask neighbors before you light fireworks near a veteran.',
    labor: 'You earned the day off. Find a cookout.', halloween: 'Trunk-or-treats and costumes. Report for candy.',
    muertos: 'Lighting a candle for the ones we still talk to.', veterans: 'Thank you for your service, and for everything your family gave too.',
    thanks: 'No veteran should eat alone. Call a post and ask about dinner.', hanukkah: 'Eight nights of light to everyone celebrating.',
    xmas: "Remember those standing watch, and call a buddy who's far from family.",
    vietnam: 'Welcome home. Thank you to everyone who served in the Vietnam era.', armed: 'For everyone wearing the uniform today, in all six branches.', womenvets: 'Honoring the women who served, past and present.',
    army: 'Serving since June 14, 1775, and the flag was adopted on the same date in 1777.', coast: 'Semper Paratus since August 4, 1790.', purple: 'Honoring everyone wounded or killed in action.',
    nine11: 'We remember September 11, 2001, and everyone who answered the call.', airforce: 'Aim high. An independent branch since September 18, 1947.', pow: 'You are not forgotten.',
    navy: 'Fair winds and following seas since October 13, 1775.', marines: 'Semper Fi since November 10, 1775. Save us some cake.', pearl: 'We remember December 7, 1941.', guard: 'Always ready since December 13, 1636.', space: 'The newest branch, born December 20, 2019.'
  },
  ins: {
    winter: ['Winter driving, handled', 'Shorter days and cold mornings. Check your tires, battery and wipers, and slow down when it’s wet.'],
    spring: ['Road trip season is opening', 'Riding, towing or launching again? Review the policy before the first trip.'],
    summer: ['Summer miles ahead', 'Heat is rough on tires and batteries. Carry water, and check your roadside help.'],
    monsoon: ['Monsoon season is here', 'Never drive into a flooded road. Ask what your policy covers for wind, hail and flood.'],
    fall: ['Fall checkup time', 'A good season to compare rates and tell us what changed this year.'],
    newyear: 'New year, fresh look at your coverage. Plan a ride home before the party starts.', mlk: 'Wishing you a day of service and reflection.',
    lunar: 'Wishing you good health, good fortune and safe roads.', valentine: 'Got a new ring? Ask whether your home or renters policy covers jewelry.',
    presidents: 'Shopping the car sales? Call us before you drive off the lot.', patrick: "Don't count on luck. Line up a sober ride.",
    easter: 'Wishing you a bright day with the people you love.', earthday: 'Going paperless is an easy way to save a few trees.',
    cinco: 'Enjoy the food and music, and plan your ride home.', mother: 'Thank you to the moms who taught us to buckle up.',
    memorial: 'We honor those who died serving our country. Travel safely this weekend.', juneteenth: 'Wishing you a joyful day of freedom and family.',
    father: 'To the dads who check the oil before every trip.', july4: 'Fireworks and dry grass don’t mix. Keep a hose close and leave the big ones to the pros.',
    labor: 'Busy roads this weekend. Leave extra room and buckle up.', halloween: 'Slow down for small ghosts, and keep porch steps lit.',
    muertos: 'Remembering the people who shaped us.', veterans: 'Thank you, veterans. Ask us about military discounts.',
    thanks: 'We’re thankful for our neighbors. Watch the turkey fryer and drive rested.', hanukkah: 'Wishing you eight bright nights. Keep candles away from curtains.',
    xmas: 'Keep gifts out of sight in the car, and water the tree. Warm wishes from our office.',
    rvshow: 'Main Street gets crowded January 15 to 23, 2027. Ask about RV coverage before you squeeze into a spot.', rodeo: 'Rodeo week in Prescott runs June 28 to July 4, 2027. Expect full parking and closed streets.'
  },
  town: {
    winter: ['Winter looks good on us', 'Cool mornings, clear skies and plenty to do. See what’s happening this week.'],
    spring: ['Spring has sprung', 'Blooms, festivals and patio weather. Get out and see the neighbors.'],
    summer: ['Hello, summer', 'Start early, find some shade and save the evenings for music.'],
    monsoon: ['Monsoon season is here', 'Big clouds, big sunsets and that rain smell. Stay out of flooded washes.'],
    fall: ['Fall is in the air', 'Cooler evenings, harvest markets and weekend festivals.'],
    newyear: 'Here’s to a bright year with good neighbors.', mlk: 'Find a way to serve your community today.',
    lunar: 'Good fortune to every neighbor celebrating.', valentine: "Love where you live. It's Arizona's birthday too: statehood came on February 14, 1912.",
    presidents: 'Some offices close for the holiday, so check before you go.', patrick: 'Wear a little green and support a local spot.',
    easter: 'Egg hunts, brunch and spring sunshine.', earthday: 'Plant something, pick up a trail or walk to the market.',
    cinco: 'Local kitchens do it best. Eat out and stay for the music.', mother: 'Treat Mom to a local brunch or a bunch of flowers.',
    memorial: 'We remember those who gave their lives. Look for a local ceremony.', juneteenth: 'Celebrating freedom, history and community.',
    father: 'Take Dad out for breakfast, a hike or a round of golf.', july4: 'Fire rules vary by town. Check what’s allowed, then enjoy the show.',
    labor: 'One more long weekend. Spend it close to home.', halloween: 'Costumes, pumpkins and trick-or-treat streets. Drive slowly after dark.',
    muertos: 'Marigolds, music and memories for those we love.', veterans: 'Thank you to the veterans in our community.',
    thanks: 'Give thanks, shop small and check on a neighbor.', hanukkah: 'Eight nights of light to every neighbor celebrating.',
    xmas: 'Lights, music and hometown cheer all month.', rvshow: 'The Big Tent runs January 15 to 23, 2027. Expect busy roads and a lot of new friends.', rodeo: 'The rodeo runs June 28 to July 4, 2027. Dust off the boots and get downtown early.'
  },
  prism: {
    winter: ['The season of rest', 'Nothing blooms all year. Let the quiet do its work, and keep a candle lit.'],
    spring: ['The season of new light', 'Something in you is ready to open. Give it air, water and time.'],
    summer: ['The season of full sun', 'Be seen, be warm and be exactly who you are.'],
    monsoon: ['The season of full sun', 'Be seen, be warm and be exactly who you are.'],
    fall: ['The season of letting go', 'The trees make it look easy. What are you ready to set down?'],
    newyear: "You don't need a new you. Choose one word to carry into the year.", mlk: 'Love is an action. Choose one today.',
    lunar: 'A new moon and a new page. What do you wish to welcome?', valentine: 'Every love counts here, starting with the love you give yourself.',
    patrick: 'Notice one small piece of luck today.', easter: 'A gentle day of hope and new beginnings.',
    earthday: 'Put your feet on the ground, breathe and thank the earth that holds you.', cinco: 'Color, music and joy are good for the spirit.',
    mother: 'For mothers by birth, by choice and by heart. If today is tender, be gentle with yourself.', memorial: 'A quiet moment for those who gave their lives, and for all who miss them.',
    juneteenth: 'Honoring freedom, and everyone still reaching for it.', father: 'For fathers by birth, by choice and by heart. If today is tender, be gentle with yourself.',
    july4: 'Celebrate the freedom to be yourself. Loud nights are hard for some, so breathe slowly.', halloween: 'Try on another side of yourself. The veil is thin and the candy is good.',
    muertos: 'Light a candle and say their names. Love doesn’t end.', veterans: 'Peace and gratitude to all who served.',
    thanks: 'Name three small things you’re grateful for. Chosen family counts as family.', hanukkah: 'One small light, and then another. That’s how darkness ends.',
    xmas: 'May your days be soft, warm and bright. If the season is heavy, you’re welcome here just as you are.',
    transday: 'You are seen, you are sacred and you belong.', springeq: 'Day and night stand in balance. Where could you use some balance too?', pride: 'Every identity, every love and every chosen family is sacred here.',
    sumsol: 'The longest day of the year. Soak in the light.', falleq: 'Day and night are even again. Gather what matters and release the rest.',
    comingout: 'In your own time, in your own way. You’re loved either way.', winsol: 'The longest night of the year, and then the light begins its way back.'
  }
};

/* ---------- choose the theme for a day ---------- */
const events = n => { const y = dt(n).getUTCFullYear(), r = []; for (const Y of [y - 1, y, y + 1]) for (const k of mine) { const s = H[k].on(Y); if (s != null) r.push({ k, s, e: s + (H[k].len || 1) - 1 }); } return r.sort((a, b) => a.s - b.s); };
const season = n => { const d = dt(n), m = d.getUTCMonth() + 1, x = m * 100 + d.getUTCDate(); return x < 301 || x >= 1201 ? 'winter' : x < 601 ? 'spring' : x < 615 ? 'summer' : x < 915 ? (S.a === 'prism' ? 'summer' : 'monsoon') : 'fall'; };
const pick = n => {
  const ev = events(n), now = ev.filter(e => e.s <= n && n <= e.e).sort((a, b) => (a.e - a.s) - (b.e - b.s))[0];
  if (now) return { ...now, when: 'now' };
  const soon = ev.find(e => e.s > n && e.s - n <= H[e.k].lead);
  if (soon) return { ...soon, when: 'soon' };
  const after = ev.find(e => e.e < n && n - e.e <= (H[e.k].tail || 0));
  return after ? { ...after, when: 'after' } : { k: season(n), when: 'season' };
};
const lookOf = p => { const id = H[p.k] ? H[p.k].look : p.k === 'winter' && !S.snow ? 'desertwinter' : p.k; const l = { ...L[id], id };
  if (id === 'xmas' && !S.snow) { l.p = ['spark', 'star']; l.how = 'twinkle'; l.row = ['xcactus', 'gift', 'lumi', 'gift2']; }
  return l; };

/* ---------- styles ---------- */
const mix = (a, p, b) => `color-mix(in srgb,${a} ${p}%,${b})`, ld = (a, b) => `light-dark(${a},${b})`;
const css = l => {
  const [c1, c2, c3, c4] = l.c, [a, b, h] = l.sky, tint = (c, x, y) => ld(mix(c, x, S.bg[0]), mix(c, y, S.bg[1]));
  const tile = (d => `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="300" viewBox="0 0 340 300">${d}</svg>`)([[50, 46, .62, -12], [212, 30, .4, 14], [292, 112, .66, 10], [128, 140, .46, -8], [36, 214, .5, 16], [224, 222, .62, -14], [322, 262, .38, 0]].map(([x, y, s, r], i) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${art(l.pat ? l.pat[i % l.pat.length] : [...l.p, ...l.row.slice(0, 1)][i % (l.p.length + Math.min(1, l.row.length))], l, i)}</g>`).join(''));
  const pat = uri(tile), sky = `linear-gradient(${a},${b} 62%,${h})`;
  let s = `:root{--bg:${tint(c1, 9, 9)}!important;--sx1:${c1};--sx2:${c2};--sx3:${c3};--sx4:${c4};--sxa:${a};--sxb:${b};--sxh:${h}}`;
  if (S.bands) s += `:root{${S.bands.map((v, i) => `${v}:${tint(l.c[i], 27, 22)}!important`).join(';')}}`;
  /* the faint pattern sits behind everything on the page */
  s += `.sx-pat{position:absolute;inset:0;background:${pat};background-size:340px 300px;opacity:.13;pointer-events:none;z-index:0}@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .sx-pat{opacity:.09}}:root[data-theme=dark] .sx-pat{opacity:.09}`;
  s += `.sx-host{position:relative;isolation:isolate}.sx-host>:not(.sx-pat):not(style):not(script){position:relative;z-index:1}`;
  if (S.a === 'prism') s += `body::before{background:radial-gradient(40% 35% at 15% 20%,${mix(c1, 38, 'transparent')},transparent 70%),radial-gradient(35% 30% at 85% 15%,${mix(c2, 38, 'transparent')},transparent 70%),radial-gradient(45% 40% at 70% 85%,${mix(c3, 34, 'transparent')},transparent 70%),radial-gradient(30% 30% at 20% 85%,${mix(c4, 34, 'transparent')},transparent 70%)!important}`;
  else if (S.pale) s += `.hero{background:linear-gradient(${mix(c1, 62, '#fff')},${mix(c2, 60, '#fff')} 48%,${mix(c3, 48, '#fff')} 82%)!important}`;
  else { s += `main .hero,.hero:not(header *),header.sx-town{background:${sky}!important}.hero.night{background:linear-gradient(${mix(a, 55, '#05030f')},${mix(b, 55, '#05030f')} 62%,${mix(h, 80, '#05030f')})!important}`; if (siteId === 'nazv') s += `.hero p{color:#fff!important}`; if (/^(lrq|lrl)$/.test(siteId)) s += `.hero .btn.alt,.hero .states span{background:${mix(a, 70, '#000')}!important}`; }
  return s;
};
const BASE = `
.sx-sky{position:absolute;inset:0;overflow:hidden;pointer-events:none;container-type:size;z-index:0}
.sx-sky.sx-fixed{position:fixed;z-index:-1}
.hero>.wrap,.hero>.in,.hero>nav{position:relative;z-index:1}
.sx-sky>i{position:absolute;left:var(--x);top:0;width:var(--s);height:var(--s);opacity:var(--o);transform:translateY(calc(var(--y)*1cqh)) rotate(var(--r))}
.sx-sky svg{display:block;width:100%!important;height:100%!important;margin:0!important;overflow:visible}
.sx-fall>i{animation:sxfall var(--d) linear var(--w) infinite}.sx-rise>i{animation:sxrise var(--d) linear var(--w) infinite}.sx-rain>i{animation:sxrain calc(var(--d)*.16) linear var(--w) infinite}
.sx-float>i{animation:sxfloat calc(var(--d)*.7) ease-in-out var(--w) infinite alternate}.sx-twinkle>i{animation:sxtw calc(var(--d)*.3) ease-in-out var(--w) infinite alternate}
.sx-burst>i{animation:sxburst calc(var(--d)*.32) ease-out var(--w) infinite}.sx-fly>i{animation:sxfly calc(var(--d)*1.5) linear var(--w) infinite}
@keyframes sxfall{from{transform:translate(0,-70px) rotate(0)}50%{transform:translate(26px,50cqh) rotate(160deg)}to{transform:translate(-8px,calc(100cqh + 20px)) rotate(330deg)}}
@keyframes sxrise{from{transform:translate(0,calc(100cqh + 10px)) rotate(-8deg)}50%{transform:translate(20px,50cqh) rotate(8deg)}to{transform:translate(-6px,-80px) rotate(-8deg)}}
@keyframes sxrain{from{transform:translate(16px,-60px) rotate(8deg)}to{transform:translate(-30px,calc(100cqh + 20px)) rotate(8deg)}}
@keyframes sxfloat{from{transform:translate(0,calc(var(--y)*1cqh)) rotate(calc(var(--r) - 8deg))}to{transform:translate(28px,calc(var(--y)*1cqh - 26px)) rotate(calc(var(--r) + 12deg))}}
@keyframes sxtw{from{opacity:.15;transform:translateY(calc(var(--y)*1cqh)) scale(.6)}to{opacity:var(--o);transform:translateY(calc(var(--y)*1cqh)) scale(1)}}
@keyframes sxburst{0%{opacity:0;transform:translateY(calc(var(--y)*1cqh)) scale(.1)}25%{opacity:var(--o)}70%{opacity:var(--o);transform:translateY(calc(var(--y)*1cqh)) scale(1)}100%{opacity:0;transform:translateY(calc(var(--y)*1cqh + 14px)) scale(1.12)}}
@keyframes sxfly{from{transform:translate(-20cqw,calc(var(--y)*1cqh))}25%{transform:translate(20cqw,calc(var(--y)*1cqh - 30px)) rotate(-6deg)}50%{transform:translate(50cqw,calc(var(--y)*1cqh + 14px)) rotate(5deg)}75%{transform:translate(82cqw,calc(var(--y)*1cqh - 24px)) rotate(-5deg)}to{transform:translate(120cqw,calc(var(--y)*1cqh))}}
.sx-fly>i{left:0}.sx-off .sx-sky>i,.sx-still>i{animation-play-state:paused!important}
@media(max-width:700px){.sx-sky>i:nth-child(3n){display:none}.sx-sky{opacity:.6}#sx-next li:nth-child(n+4){display:none!important}}.sx-after{background-color:var(--sxh)}
.sx-row{position:absolute;left:0;right:0;bottom:4px;display:flex;justify-content:space-around;padding:0 2%;pointer-events:none;z-index:0}.sx-row svg{width:clamp(28px,4.4vw,50px)!important;height:clamp(28px,4.4vw,50px)!important;margin:0!important;flex:none}@media(max-width:700px){.sx-row svg:nth-child(2n){display:none}}
.sx-gar{position:relative;z-index:1;height:46px;background-repeat:repeat-x;background-size:360px 46px;pointer-events:none}
#sx-next{background:linear-gradient(100deg,var(--sxa),var(--sxb));color:#fff;position:relative;overflow:hidden;font-size:17px;line-height:1.5}
#sx-next *{box-sizing:border-box}#sx-next .sx-in{max-width:1240px;margin:0 auto;padding:26px max(5vw,16px);display:grid;gap:22px 44px;grid-template-columns:minmax(0,1fr);position:relative;z-index:1}
@media(min-width:860px){#sx-next .sx-in{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:center}}
#sx-next .sx-m{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 18px;align-items:start}#sx-next .sx-m>svg{width:clamp(56px,9vw,92px);height:auto}
#sx-next h2{color:#fff;margin:0;font-size:clamp(26px,4.2vw,38px);line-height:1.1}#sx-next p{color:#fff;margin:8px 0 0;max-width:56ch;font-size:17px}
#sx-next .sx-b{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;grid-column:1/-1}#sx-next .sx-b>*,#sx-next select{font-family:inherit;font-size:16px;line-height:1.2;font-weight:600;min-height:44px;padding:8px 18px;border-radius:99px;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}
#sx-next .sx-go{background:#fff;color:var(--sxa);border:2px solid #fff}#sx-next .sx-al{background:transparent;color:#fff;border:2px solid #ffffffb0}#sx-next :focus-visible{outline:3px solid #ffd34d;outline-offset:3px}
#sx-next ul{list-style:none;margin:0;padding:0;display:grid}#sx-next li{display:grid;grid-template-columns:66px minmax(0,1fr) auto;gap:12px;padding:8px 0;border-top:1px solid #ffffff44;font-size:16px;margin:0}#sx-next li:first-child{border-top:0}#sx-next li b{color:#ffe39a;font-weight:700}#sx-next li span:last-child{color:#fff}
#sx-next label{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;font-size:15px;font-weight:600;margin-top:12px;color:#fff}#sx-next select{background:#fff;color:#1c1830;border:0;width:auto;max-width:100%;font-weight:500;min-height:44px}
.sx-pop{position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden}.sx-pop i{position:absolute;left:50%;top:58%;width:34px;height:34px;animation:sxpop 1.700s cubic-bezier(.15,.7,.4,1) forwards}@keyframes sxpop{from{transform:scale(.2)}70%{opacity:1}to{transform:translate(var(--tx),var(--ty)) rotate(var(--r));opacity:0}}
@media(prefers-reduced-motion:reduce){.sx-sky>i,.sx-pop i{animation:none!important}}`;

/* ---------- drawing helpers ---------- */
function art(name, l, i = 0) {
  const c = l.c[i % l.c.length];
  if (name === 'tree0') return `<path d="M-4 20H4V31H-4z" fill="#6b4630"/><path d="M0-28 14-9H8L20 6H12L26 22H-26L-12 6H-20L-8-9H-14z" fill="#1f7a5c"/><path d="M0-28 14-9Q0-15-14-9zM-20 6-10-3Q0 3 10-3L20 6Q0 0-20 6zM-26 22-15 10Q0 17 15 10L26 22Q0 14-26 22z" fill="#fff"/>`;
  if (name === 'gift2') return M.gift('#1f8a4c', '#ffffff');
  if (name === 'rv2') return M.rv('#19a396');
  if (['snow', 'spark'].includes(name)) return M[name]();
  if (name === 'butterfly') return M.butterfly(c, l.c[(i + 1) % l.c.length]);
  if (name === 'leaf' || name === 'maple' || name === 'star' || name === 'heart' || name === 'flower' || name === 'egg' || name === 'tulip' || name === 'balloon' || name === 'burst' || name === 'crystal' || name === 'pop' || name === 'candle' || name === 'tie') return M[name](name === 'star' && l.how === 'twinkle' ? ['#ffd34d', '#fff', '#ffe9a8'][i % 3] : c);
  return M[name]();
}
function garland(l) {
  const [kind, cols] = l.g, n = 9, W = 360, ry = x => 5 + 11 * Math.sin(Math.PI * (x % 180) / 180);
  let o = `<path d="M0 5Q90 27 180 5T360 5" transform="scale(1 1)" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2"/>`.replace('Q90 27 180 5T360 5', 'Q90 27 180 5Q270 27 360 5');
  for (let i = 0; i < n; i++) {
    const x = 20 + i * 40, y = ry(x), c = cols[i % cols.length], t = s => `<g transform="translate(${x} ${(y + 32 * s).toFixed(1)}) scale(${s})">`;
    if (kind === 'flagt') o += `<path d="M${x - 14} ${y - 1}H${x + 14}L${x} ${y + 25}z" fill="${c}"/>`;
    else if (kind === 'papel') o += `<path d="M${x - 17} ${y - 1}H${x + 17}V${y + 23}l-5.700-5-5.600 5-5.700-5-5.700 5-5.600-5-5.700 5z" fill="${c}"/><g fill="#1b0c30" opacity=".45"><path d="M${x} ${y + 3}l5 6-5 6-5-6z"/><circle cx="${x - 10}" cy="${y + 7}" r="2.500"/><circle cx="${x + 10}" cy="${y + 7}" r="2.500"/></g>`;
    else if (kind === 'bandana') o += `<path d="M${x - 17} ${y - 1}H${x + 17}L${x} ${y + 25}z" fill="${c}"/><g fill="#fff"><circle cx="${x - 7}" cy="${y + 5}" r="1.800"/><circle cx="${x + 7}" cy="${y + 5}" r="1.800"/><circle cx="${x}" cy="${y + 6}" r="1.800"/><circle cx="${x}" cy="${y + 14}" r="1.800"/></g>`;
    else if (kind === 'starg') o += t(.36) + M.star(c) + '</g>';
    else o += t(kind === 'bulb' ? .38 : .42) + M[kind](...(c === '#fff' ? [] : [c])) + '</g>';
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="46" viewBox="0 0 ${W} 46">${o}</svg>`);
}
const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
function pieces(l) {
  const N = { fall: 22, rain: 34, rise: 14, float: 12, twinkle: 24, burst: 8, fly: 7 }[l.how], q = S.a === 'ins' ? .75 : 1;
  const size = { fall: [12, 26], rain: [8, 15], rise: [18, 38], float: [22, 44], twinkle: [8, 24], burst: [90, 200], fly: [36, 66] }[l.how];
  return Array.from({ length: Math.round(N * q) }, (_, i) => {
    const a = rnd(i + 1), b = rnd(i + 50), c = rnd(i + 99), d = 14 + 14 * rnd(i + 150), s = size[0] + (size[1] - size[0]) * c;
    const x = l.how === 'burst' || l.how === 'float' ? 46 + 48 * ((i * .37 + a * .2) % 1) : 100 * ((i * .618 + a * .15) % 1) - 1;
    const y = l.how === 'burst' ? 2 + 40 * b : l.how === 'twinkle' ? 3 + 62 * b : l.how === 'fly' ? 6 + 46 * b : 8 + 74 * b;
    return `<i style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)};--s:${s.toFixed(0)}px;--o:${{ fall: .75, rain: .5, rise: .7, float: .85, twinkle: .9, burst: .8, fly: i % 2 ? .38 : .95 }[l.how]};--r:${(b * 40 - 20).toFixed(0)}deg;--d:${d.toFixed(1)}s;--w:-${(a * d).toFixed(1)}s">${svg(art(l.p[i % l.p.length], l, i))}</i>`;
  }).join('');
}
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt() + ';');

/* ---------- put it on the page ---------- */
let cur, look, forced = null, day = todayN();
const st1 = el('style'), st2 = el('style'); st1.textContent = BASE; document.head.append(st1, st2);
let still = false; try { still = localStorage.getItem('sx-still') === '1'; } catch (e) {}
const IO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('sx-still', !e.isIntersecting))) : null;
const fmt = (n, o) => dt(n).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const cap = s => s[0].toUpperCase() + s.slice(1);
const days = x => x === 1 ? '1 day' : x + ' days';

function words(p, n) {
  const w = T[S.a][p.k];
  if (p.when === 'season') return w;
  const h = H[p.k], t = w || '';
  if (p.when === 'peek') return [cap(h.n.replace(/^the /, '')), t];
  if (p.when === 'after') return [h.hi || cap(h.n), t];
  if (p.when === 'now') return [h.hi || (h.len ? cap(h.n) : 'Today is ' + h.n), t];
  if (h.calm) return [`${cap(h.n)} is ${fmt(p.s, { weekday: 'long', month: 'long', day: 'numeric' })}`, t];
  return [`${days(p.s - n)} until ${h.n}`, t];
}
function ribbon(n) {
  const [title, text] = words(cur, n), h = H[cur.k], calm = h && h.calm, icon = (look.row[0] || look.p[0]), list = events(n).filter(e => e.s > n && !(cur.when !== 'peek' && e.k === cur.k && e.s === cur.s)).slice(0, 4);
  const hasLink = document.querySelector(S.link[0]) || /^(quartz|tucson|cotton|prescott)$/.test(siteId);
  const box = document.getElementById('sx-next') || el('div'); box.id = 'sx-next'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Season and holidays');
  box.innerHTML = `<div class="sx-in"><div class="sx-m">${svg(art(icon, look, 0))}<div><h2>${esc(title)}</h2><p>${esc(text)}</p></div><div class="sx-b">${hasLink ? `<a class="sx-go" href="${S.link[0]}">${S.link[1]}</a>` : ''}${calm ? '' : `<button type="button" class="${hasLink ? 'sx-al' : 'sx-go'}" data-sx="pop">Celebrate</button>`}<button type="button" class="sx-al" data-sx="still" aria-pressed="${still}">${still ? 'Play motion' : 'Pause motion'}</button></div></div>
<div><ul>${list.map(e => `<li><b>${fmt(e.s, { month: 'short', day: 'numeric' })}</b><span>${esc(cap(H[e.k].n.replace(/^the /, '')))}</span><span>${e.s - n === 1 ? 'tomorrow' : 'in ' + days(e.s - n)}</span></li>`).join('')}</ul><label>Peek at another look <select id="sx-peek"><option value="">Today's look</option>${['winter', 'spring', 'summer', ...(S.a === 'prism' ? [] : ['monsoon']), 'fall'].map(k => `<option value="${k}">${cap(k)}</option>`).join('')}${[...new Set(events(n).filter(e => e.s >= n).map(e => e.k))].map(k => `<option value="${k}">${esc(cap(H[k].n.replace(/^the /, '')))}</option>`).join('')}</select></label></div></div>`;
  box.querySelector('select').value = forced || '';
  return box;
}
function dress() {
  document.documentElement.classList.toggle('sx-off', still);
  const town = !!document.querySelector('header.top .hero');
  const hero = town ? document.querySelector('header.top') : document.querySelector('.hero'); if (!hero || hero.dataset.sx === look.id + cur.k + cur.when) return;
  document.querySelectorAll('.sx-gar,.sx-sky,.sx-row').forEach(e => e.remove());
  hero.dataset.sx = look.id + cur.k + cur.when;
  const gar = el('div', 'sx-gar'), sky = el('div', 'sx-sky sx-' + look.how, pieces(look)); gar.style.backgroundImage = garland(look);
  for (const e of [gar, sky]) e.setAttribute('aria-hidden', 'true');
  if (S.a === 'prism') { sky.classList.add('sx-fixed'); gar.classList.add('sx-dark'); document.body.append(sky); hero.before(gar); }
  else {
    if (town) hero.classList.add('sx-town'); if (getComputedStyle(hero).position === 'static') hero.style.position = 'relative';
    const inner = hero.querySelector(':scope>.wrap,:scope>.in') || hero.firstElementChild;
    if (town) { for (const k of hero.children) if (getComputedStyle(k).position === 'static') { k.style.position = 'relative'; k.style.zIndex = 1; } hero.prepend(sky); hero.after(gar); gar.classList.add('sx-after'); }
    else { hero.insertBefore(gar, inner); hero.insertBefore(sky, inner); }
    if (look.row.length) { const r = el('div', 'sx-row', Array.from({ length: 12 }, (_, i) => svg(art(look.row[i % look.row.length], look, i))).join('')); r.setAttribute('aria-hidden', 'true'); if (town) sky.append(r); else hero.append(r); }
    if (IO) IO.observe(sky);
  }
  const n = todayN(), box = ribbon(n), glance = document.getElementById('next');
  if (glance) glance.after(box); else if (S.a === 'prism' || town) (town ? gar : hero).after(box); else hero.after(box);
  if (S.greet) { const e = hero.querySelector('.eyebrow'), h = H[cur.k]; if (e) e.textContent = (cur.when !== 'season' && h && h.hi && !h.calm && !/^It’s/.test(h.hi) ? h.hi : { winter: 'Winter greetings', spring: 'Spring greetings', summer: 'Summer greetings', monsoon: 'Monsoon greetings', fall: 'Fall greetings' }[season(n)]) + ' from ' + S.greet; }
}
function pattern() {
  const hosts = S.bands ? document.querySelectorAll('section.band') : [document.querySelector('main') || document.body];
  if (S.a === 'prism') { if (!document.querySelector('body>.sx-pat')) { const p = el('div', 'sx-pat'); p.style.cssText = 'position:fixed;z-index:-1'; document.body.append(p); } return; }
  hosts.forEach(h => { if (h.querySelector(':scope>.sx-pat')) return; h.classList.add('sx-host'); const p = el('div', 'sx-pat'); p.setAttribute('aria-hidden', 'true'); h.prepend(p); });
}
function apply() {
  day = todayN(); cur = forced ? { k: forced, when: H[forced] ? 'peek' : 'season' } : pick(day); look = lookOf(cur);
  st2.textContent = css(look); document.documentElement.dataset.season = cur.k; pattern();
  document.querySelectorAll('[data-sx-hero]').forEach(e => e.remove()); const h = document.querySelector('[data-sx]:not(button)'); if (h) delete h.dataset.sx; dress();
}
function pop() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const names = [...look.p, ...look.row].filter(x => !['drop', 'tree0'].includes(x)), box = el('div', 'sx-pop', Array.from({ length: 46 }, (_, i) => { const a = rnd(i + Date.now() % 997) * 6.283, r = 25 + 40 * rnd(i + 7); return `<i style="--tx:${(Math.cos(a) * r).toFixed(0)}vw;--ty:${(Math.sin(a) * r - 14).toFixed(0)}vh;--r:${(rnd(i) * 720 - 360).toFixed(0)}deg">${svg(art(names[i % names.length], look, i))}</i>`; }).join(''));
  box.setAttribute('aria-hidden', 'true'); document.body.append(box); setTimeout(() => box.remove(), 1800);
}
document.addEventListener('click', e => { const b = e.target.closest('#sx-next [data-sx]'); if (!b) return; if (b.dataset.sx === 'pop') pop(); else { still = !still; try { localStorage.setItem('sx-still', still ? '1' : '0'); } catch (x) {} document.documentElement.classList.toggle('sx-off', still); b.textContent = still ? 'Play motion' : 'Pause motion'; b.setAttribute('aria-pressed', still); } });
document.addEventListener('change', e => { if (e.target.id === 'sx-peek') { forced = e.target.value || null; apply(); const s = document.getElementById('sx-peek'); if (s) s.focus({ preventScroll: true }); } });

const start = () => {
  apply();
  /* some sites redraw their page as you move around, so put the decorations back each time */
  const app = document.getElementById('app'); if (app) new MutationObserver(() => { pattern(); dress(); }).observe(app, { childList: true });
  /* a page left open changes by itself at midnight */
  setInterval(() => { if (todayN() !== day) apply(); }, 6e5); document.addEventListener('visibilitychange', () => { if (!document.hidden && todayN() !== day) apply(); });
};
window.SeasonTheme = { pick, events, looks: L, holidays: H, texts: T, sites: SITES };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
