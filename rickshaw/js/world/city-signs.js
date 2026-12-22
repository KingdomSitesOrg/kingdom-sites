// Signboards, billboards, film posters and road signs, drawn with canvas 2D
// into two atlases. Every business, product and film is invented.

import { canvasTexture } from '../render/texbaker.js';
import { makeRng, TAU } from '../core/util.js';

const FONT = '"Hind Siliguri","Baloo Da 2","Noto Sans Bengali","Kohinoor Bangla","Bangla Sangam MN","Nirmala UI","Noto Sans",sans-serif';

// name, small line, what the shop inside looks like (see SHOP in city-facade), icon, background, letters, outline
const SHOPS = [
  ['মায়ের দোয়া হোটেল এন্ড রেস্টুরেন্ট', 'ভাত, মাছ, মাংস, বিরিয়ানি', 3, 'bowl', '#b3201b', '#ffe14a', '#5a0a08'],
  ['আরোগ্য ফার্মেসী', 'এখানে সকল প্রকার ঔষধ পাওয়া যায়', 2, 'cross', '#f1efe6', '#0d7a3e', null],
  ['জননী বস্ত্রালয়', 'শাড়ি, থ্রি-পিস ও পাঞ্জাবি', 1, 'shirt', '#6a1a5a', '#fff2c4', '#2a0824'],
  ['রাজধানী টেলিকম', 'মোবাইল সার্ভিসিং ও রিচার্জ', 2, 'phone', '#0b4fa0', '#ffffff', '#062a5a'],
  ['ভাই ভাই ভ্যারাইটি স্টোর', 'খুচরা ও পাইকারি বিক্রেতা', 0, 'bag', '#f0c419', '#b3141b', '#fff4c0'],
  ['রূপসী জুয়েলার্স', '২২ ক্যারেট স্বর্ণালংকার', 2, 'gem', '#3a0f14', '#f1c75a', '#1a0508'],
  ['মিষ্টিমুখ মিষ্টান্ন ভাণ্ডার', 'দই, মিষ্টি ও খাঁটি ঘি', 3, 'bowl', '#e9dcc0', '#a3151c', null],
  ['আলো ইলেকট্রনিক্স', 'টিভি, ফ্রিজ, ফ্যান, লাইট', 5, 'bulb', '#101a3a', '#ffd83a', '#000615'],
  ['বই বিচিত্রা লাইব্রেরি', 'স্কুল ও কলেজের বই, খাতা, কলম', 5, 'book', '#13603d', '#ffffff', '#07331f'],
  ['মেঘনা হার্ডওয়্যার স্টোর', 'রড, সিমেন্ট, রং ও স্যানিটারি', 4, 'gear', '#d8d3c4', '#17324f', null],
  ['পায়ে পায়ে সু স্টোর', 'জুতা ও স্যান্ডেল', 5, 'shoe', '#c4431c', '#fff6dd', '#5e1c08'],
  ['কাচ্চি ঘর', 'কাচ্চি বিরিয়ানি ও বোরহানি', 3, 'bowl', '#211510', '#f3b13c', '#000000'],
  ['ডিজিটাল ফটোকপি এন্ড কম্পিউটার', 'কম্পোজ, প্রিন্ট, ছবি তোলা', 2, 'phone', '#f2f1ea', '#1748a6', null],
  ['নিউ স্টার টেইলার্স', 'জেন্টস ও লেডিস', 1, 'shirt', '#0f3d6e', '#ffe9a8', '#05203c'],
  ['সততা ডিপার্টমেন্টাল স্টোর', 'নিত্যপ্রয়োজনীয় সকল পণ্য', 0, 'bag', '#1c7a43', '#fdf6d8', '#0a3a1e'],
  ['চশমা ঘর', 'চোখ পরীক্ষা ও চশমা', 2, 'glasses', '#e9e4d4', '#8a1532', null],
  ['দন্ত সেবা ডেন্টাল কেয়ার', 'ডেন্টাল সার্জন', 2, 'cross', '#0e7f8c', '#ffffff', '#064049'],
  ['বন্ধু সেলুন', 'এসি ও নন-এসি', 2, 'scissors', '#7d1212', '#ffffff', '#360505'],
  ['মডার্ন মোটর ওয়ার্কশপ', 'ইঞ্জিন, ওয়েল্ডিং ও রং', 4, 'gear', '#27465c', '#f4f1e4', '#0d1d28'],
  ['পুষ্পবিতান', 'ফুলের দোকান', 0, 'flower', '#f2e6ec', '#b0246a', null],
  ['আরাম বেডিং স্টোর', 'লেপ, তোষক, বালিশ', 1, 'bag', '#1b5c8c', '#ffe25a', '#08304e'],
  ['সাইকেল এন্ড রিকশা পার্টস', 'টায়ার, টিউব, চেইন', 4, 'gear', '#e2b91c', '#1a1a1a', null],
  ['মডার্ন ব্যাটারি হাউস', 'আইপিএস, সোলার, ব্যাটারি', 4, 'bulb', '#a61d1d', '#ffffff', '#430808'],
  ['নীলাকাশ ট্রাভেলস', 'বিমান ও বাসের টিকিট', 2, 'plane', '#2f86c4', '#ffffff', '#0c3f66'],
  ['তাজা ফল ভাণ্ডার', 'দেশি ও বিদেশি ফল', 0, 'fruit', '#2c8a35', '#fff04a', '#0d3f13'],
  ['শাপলা স্টুডিও', 'ছবি ও ভিডিও', 2, 'flower', '#38225c', '#f6d6ff', '#170a2a'],
  ['নবরূপা শাড়ি ঘর', 'জামদানি, কাতান, সুতি', 1, 'shirt', '#c01f56', '#fff0c8', '#570a24'],
  ['শিশু মেলা', 'খেলনা ও শিশুদের পোশাক', 5, 'fruit', '#f4d21f', '#d11f6a', '#fff8cf'],
  ['গৃহশোভা ফার্নিচার', 'খাট, আলমারি, সোফা', 4, 'bag', '#5a3418', '#fbe3b0', '#27140a'],
  ['চা বিলাস', 'চা, কফি, নাস্তা', 3, 'bowl', '#234d2c', '#f7e8b8', '#0c2412'],
  ['কৃষক বীজ ভাণ্ডার', 'সার, বীজ ও কীটনাশক', 4, 'fruit', '#e7e2cf', '#2d6b1f', null],
  ['সোনালি রোদ বেকারি', 'কেক, বিস্কুট, পাউরুটি', 0, 'bowl', '#f0a81e', '#6b1a10', '#ffe9b0'],
  ['স্মার্ট ফ্যাশন', 'শার্ট, প্যান্ট, টি-শার্ট', 1, 'shirt', '#17181c', '#ffffff', '#000000'],
  ['মা মনি কসমেটিকস', 'প্রসাধনী ও উপহার সামগ্রী', 0, 'gem', '#d64a86', '#ffffff', '#6c1a3e'],
  ['উত্তরণ কোচিং সেন্টার', 'ষষ্ঠ থেকে দ্বাদশ শ্রেণি, ভর্তি চলছে', 5, 'book', '#f4f0df', '#c0161c', null],
  ['শহর ডায়াগনস্টিক সেন্টার', 'এক্স-রে, ইসিজি, প্যাথলজি', 2, 'cross', '#0c5e9c', '#ffffff', '#04304f'],
  ['হোটেল নদীবাংলা (আবাসিক)', 'HOTEL NODI BANGLA', 3, 'bag', '#7a1420', '#ffe08a', '#35070c'],
  ['জনপদ ব্যাংক', 'শহর শাখা', 2, 'gem', '#0a5a48', '#ffffff', '#04332a'],
  ['দ্রুতগামী কুরিয়ার সার্ভিস', 'পার্সেল ও ডকুমেন্ট', 5, 'plane', '#e8601c', '#ffffff', '#6e2606'],
  ['পানসি স্টেশনারি', 'কাগজ, কলম, উপহার', 5, 'book', '#e6ecef', '#16457d', null],
];
const VERT = [[['ফা', 'র্মে', 'সী'], '#0d7a3e', '#ffffff'], [['কো', 'চিং'], '#c0161c', '#ffee6a'], [['বি', 'রি', 'য়া', 'নি'], '#8a1410', '#ffd84a'], [['মো', 'বা', 'ই', 'ল'], '#0b4fa0', '#ffffff'], [['ডে', 'ন্টা', 'ল'], '#0e7f8c', '#ffffff'], [['চ', 'শ', 'মা'], '#f0e9d6', '#8a1532'], [['হো', 'টে', 'ল'], '#3d1258', '#ffe58a']];
const WIDE = [
  ['শাপলা সুপার মার্কেট', 'SHAPLA SUPER MARKET', '#a5171c', '#ffffff'], ['মেঘদূত প্লাজা', 'MEGHDOOT PLAZA', '#0c2f5c', '#ffe08a'],
  ['নদীবাংলা শপিং কমপ্লেক্স', 'NODI BANGLA SHOPPING COMPLEX', '#e9e6da', '#0e5c3f'], ['নিউ মার্কেট', 'NEW MARKET, SONAPUR', '#0b5a3c', '#ffffff'],
  ['সোনাপুর ডিগ্রি কলেজ', 'স্থাপিত ১৯৬৮', '#7c1b1b', '#fff3cf'], ['সোনাপুর জেনারেল হাসপাতাল', 'SONAPUR GENERAL HOSPITAL', '#f4f3ee', '#b01218'],
  ['চিত্রবাণী সিনেমা', 'CHITROBANI', '#1c0d2e', '#ffcf3a'], ['সোনাপুর কেন্দ্রীয় জামে মসজিদ', 'সকলের জন্য উন্মুক্ত', '#0c4b36', '#f7efcf'],
];
export const SHOP_COUNT = SHOPS.length;
/** Interior type of shop sign i (0 grocery, 1 cloth, 2 white cabinets, 3 eating house, 4 hardware, 5 mixed). */
export const shopType = (i) => SHOPS[i][2];
export const WIDE_ID = { mall: 0, plaza: 1, complex: 2, newmarket: 3, college: 4, hospital: 5, cinema: 6, mosque: 7 };

function icon(g, k, x, y, s, c) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.09; g.lineCap = 'round'; g.lineJoin = 'round';
  const P = new Path2D();
  switch (k) {
    case 'cross': g.fillRect(-0.14, -0.42, 0.28, 0.84); g.fillRect(-0.42, -0.14, 0.84, 0.28); break;
    case 'bowl': P.arc(0, 0.02, 0.42, 0, Math.PI); g.fill(P); g.fillRect(-0.2, 0.4, 0.4, 0.07); for (const i of [-0.2, 0, 0.2]) { g.beginPath(); g.moveTo(i, -0.08); g.bezierCurveTo(i - 0.12, -0.2, i + 0.12, -0.28, i, -0.44); g.stroke(); } break;
    case 'shirt': g.beginPath(); for (const [a, b] of [[-0.18, -0.4], [-0.46, -0.2], [-0.34, 0.02], [-0.24, -0.05], [-0.24, 0.42], [0.24, 0.42], [0.24, -0.05], [0.34, 0.02], [0.46, -0.2], [0.18, -0.4], [0, -0.28]]) g.lineTo(a, b); g.closePath(); g.fill(); break;
    case 'phone': g.fillRect(-0.24, -0.44, 0.48, 0.88); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.75; g.fillRect(-0.18, -0.34, 0.36, 0.6); break;
    case 'bag': g.fillRect(-0.34, -0.16, 0.68, 0.58); g.beginPath(); g.arc(0, -0.16, 0.18, Math.PI, 0); g.stroke(); break;
    case 'gem': g.beginPath(); for (const [a, b] of [[-0.26, -0.3], [0.26, -0.3], [0.44, -0.06], [0, 0.42], [-0.44, -0.06]]) g.lineTo(a, b); g.closePath(); g.fill(); break;
    case 'bulb': g.beginPath(); g.arc(0, -0.1, 0.3, 0, TAU); g.fill(); g.fillRect(-0.12, 0.2, 0.24, 0.22); break;
    case 'book': g.fillRect(-0.44, -0.3, 0.41, 0.6); g.fillRect(0.03, -0.3, 0.41, 0.6); break;
    case 'gear': for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.fillRect(-0.09, -0.46, 0.18, 0.2); } g.beginPath(); g.arc(0, 0, 0.32, 0, TAU); g.arc(0, 0, 0.13, 0, TAU, true); g.fill(); break;
    case 'shoe': g.beginPath(); g.moveTo(-0.44, -0.2); g.lineTo(-0.12, -0.24); g.quadraticCurveTo(0, 0.02, 0.4, 0.06); g.quadraticCurveTo(0.5, 0.12, 0.46, 0.26); g.lineTo(-0.44, 0.26); g.closePath(); g.fill(); break;
    case 'glasses': for (const i of [-0.24, 0.24]) { g.beginPath(); g.arc(i, 0, 0.19, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(-0.05, 0); g.lineTo(0.05, 0); g.stroke(); break;
    case 'scissors': for (const i of [-1, 1]) { g.beginPath(); g.moveTo(i * 0.2, -0.44); g.lineTo(-i * 0.16, 0.14); g.stroke(); g.beginPath(); g.arc(-i * 0.2, 0.28, 0.13, 0, TAU); g.stroke(); } break;
    case 'flower': for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.beginPath(); g.ellipse(0, -0.28, 0.1, 0.18, 0, 0, TAU); g.fill(); } break;
    case 'plane': g.beginPath(); for (const [a, b] of [[0.46, -0.1], [0.1, 0.02], [-0.08, 0.4], [-0.18, 0.38], [-0.1, 0.06], [-0.34, 0.1], [-0.44, 0.22], [-0.5, 0.2], [-0.42, -0.02], [-0.44, -0.24], [-0.36, -0.22], [-0.26, -0.06], [-0.06, -0.08], [-0.22, -0.36], [-0.1, -0.36], [0.16, -0.12]]) g.lineTo(a, b); g.closePath(); g.fill(); break;
    default: g.beginPath(); g.arc(-0.14, 0.1, 0.24, 0, TAU); g.arc(0.2, 0.14, 0.2, 0, TAU); g.fill(); g.fillRect(-0.02, -0.4, 0.07, 0.34);
  }
  g.restore();
}

/** Text squeezed to fit a width. */
function text(g, s, x, y, size, maxW, { weight = 700, fill = '#fff', stroke = null, sw = 0.12, align = 'center', shadow = null } = {}) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const w = g.measureText(s).width, k = Math.min(1, maxW / w);
  g.save(); g.translate(x, y); g.scale(k, Math.max(k, 0.82));
  if (shadow) { g.fillStyle = shadow; g.fillText(s, size * 0.05, size * 0.06); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = size * sw; g.strokeText(s, 0, 0); }
  g.fillStyle = fill; g.fillText(s, 0, 0); g.restore();
}
/** Sun fade, scratches, dust and drips over a finished panel. */
function age(g, x, y, w, h, r, k = 1) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = `rgba(214,204,182,${0.10 * k})`; g.fillRect(x, y, w, h);
  for (let i = 0; i < 26 * k; i++) { const cx = x + r() * w, cy = y + r() * h, R = (0.05 + r() * 0.3) * h; const q = g.createRadialGradient(cx, cy, 0, cx, cy, R); q.addColorStop(0, `rgba(${r() < 0.5 ? '96,78,54' : '226,214,190'},${0.05 + r() * 0.1})`); q.addColorStop(1, 'rgba(120,100,70,0)'); g.fillStyle = q; g.fillRect(cx - R, cy - R, R * 2, R * 2); }
  for (let i = 0; i < 16 * k; i++) { const cx = x + r() * w, L = (0.2 + r() * 0.8) * h; const q = g.createLinearGradient(0, y, 0, y + L); q.addColorStop(0, `rgba(70,46,26,${0.12 + r() * 0.2})`); q.addColorStop(1, 'rgba(70,46,26,0)'); g.fillStyle = q; g.fillRect(cx, y, 1 + r() * 4, L); }
  g.strokeStyle = 'rgba(235,228,212,.35)'; for (let i = 0; i < 9 * k; i++) { const cx = x + r() * w, cy = y + r() * h; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (r() - 0.5) * 70, cy + (r() - 0.5) * 24); g.stroke(); }
  g.restore();
}

function shopSign(g, x, y, w, h, d, r, i) {
  const [bn, sub, , ic, bg, fg, ol] = d;
  const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, bg); q.addColorStop(1, bg); g.fillStyle = q; g.fillRect(x, y, w, h);
  const style = i % 4;
  if (style === 1) { g.fillStyle = fg; g.globalAlpha = 0.16; g.beginPath(); g.moveTo(x, y + h); g.quadraticCurveTo(x + w * 0.4, y + h * 0.35, x + w, y + h * 0.8); g.lineTo(x + w, y + h); g.closePath(); g.fill(); g.globalAlpha = 1; }
  if (style === 2) { g.fillStyle = fg; g.fillRect(x, y + h * 0.72, w, h * 0.28); }
  if (style === 3) { const z = g.createLinearGradient(x, y, x + w, y); z.addColorStop(0, 'rgba(255,255,255,.22)'); z.addColorStop(0.4, 'rgba(255,255,255,0)'); z.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = z; g.fillRect(x, y, w, h); }
  g.strokeStyle = fg; g.lineWidth = 4; if (style !== 2) g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  icon(g, ic, x + 58, y + h * (style === 2 ? 0.37 : 0.5), h * (style === 2 ? 0.58 : 0.66), fg);
  if (i % 3 === 0) icon(g, ic, x + w - 58, y + h * (style === 2 ? 0.37 : 0.5), h * 0.58, fg);
  const cx = x + w / 2 + (i % 3 === 0 ? 0 : 40), mw = w - (i % 3 === 0 ? 210 : 130);
  text(g, bn, cx, y + h * (style === 2 ? 0.38 : 0.40), h * 0.50, mw, { weight: 800, fill: fg, stroke: ol, sw: 0.14 });
  text(g, sub, cx, y + h * (style === 2 ? 0.865 : 0.795), h * 0.185, mw, { weight: 600, fill: style === 2 ? bg : fg });
  age(g, x, y, w, h, r, 1);
}

// ------------------------------------------------------------------ painted people for film art
function face(g, x, y, s, { skin = '#c98d5e', hair = '#16100e', female = false, tash = false, cloth = '#a01c1c', turn = 1, tint = '#e0482a' } = {}) {
  g.save(); g.translate(x, y); g.scale(s * turn, s);
  const el = (cx, cy, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, a, 0, TAU); g.fill(); };
  g.fillStyle = cloth; g.beginPath(); g.moveTo(-0.9, 1.35); g.quadraticCurveTo(-0.75, 0.62, -0.22, 0.56); g.lineTo(0.24, 0.56); g.quadraticCurveTo(0.8, 0.66, 0.95, 1.35); g.closePath(); g.fill();
  if (female) el(0.02, 0.02, 0.56, 0.68, hair); else el(-0.02, -0.16, 0.46, 0.48, hair);
  g.fillStyle = skin; g.fillRect(-0.16, 0.3, 0.33, 0.36);
  g.beginPath(); g.moveTo(-0.36, -0.22); g.bezierCurveTo(-0.38, 0.2, -0.2, 0.47, 0.03, 0.5); g.bezierCurveTo(0.26, 0.46, 0.38, 0.2, 0.36, -0.2); g.bezierCurveTo(0.3, -0.5, -0.3, -0.52, -0.36, -0.22); g.fill();
  const sh = g.createLinearGradient(-0.4, 0, 0.4, 0); sh.addColorStop(0, 'rgba(60,16,10,.70)'); sh.addColorStop(0.35, 'rgba(90,30,14,.15)'); sh.addColorStop(0.7, 'rgba(255,220,150,.22)'); sh.addColorStop(1, `${tint}66`); g.fillStyle = sh; g.fill();
  if (female) { g.fillStyle = hair; g.beginPath(); g.moveTo(-0.38, 0.05); g.quadraticCurveTo(-0.32, -0.42, 0.06, -0.46); g.quadraticCurveTo(0.36, -0.36, 0.38, 0.02); g.quadraticCurveTo(0.5, -0.5, 0, -0.62); g.quadraticCurveTo(-0.52, -0.5, -0.38, 0.05); g.fill(); el(0.05, -0.33, 0.035, 0.035, '#d01c22'); }
  else { g.fillStyle = hair; g.beginPath(); g.moveTo(-0.38, -0.06); g.quadraticCurveTo(-0.36, -0.32, -0.1, -0.34); g.quadraticCurveTo(0.2, -0.42, 0.37, -0.1); g.quadraticCurveTo(0.5, -0.62, 0.02, -0.66); g.quadraticCurveTo(-0.5, -0.62, -0.38, -0.06); g.fill(); }
  for (const e of [-0.15, 0.17]) { el(e, -0.03, 0.078, 0.036, '#f3e6d2'); el(e + 0.012, -0.03, 0.034, 0.036, '#160c08'); g.strokeStyle = '#120a08'; g.lineCap = 'round'; g.lineWidth = female ? 0.026 : 0.05; g.beginPath(); g.moveTo(e - 0.1, -0.115); g.quadraticCurveTo(e, -0.17, e + 0.1, -0.115); g.stroke(); g.lineWidth = 0.018; g.beginPath(); g.moveTo(e - 0.09, -0.045); g.quadraticCurveTo(e, -0.09, e + 0.09, -0.04); g.stroke(); }
  g.strokeStyle = 'rgba(70,22,10,.65)'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0.05, -0.02); g.lineTo(0.09, 0.14); g.lineTo(-0.01, 0.165); g.stroke();
  el(0.02, 0.28, female ? 0.095 : 0.11, female ? 0.036 : 0.026, female ? '#b31322' : '#8a3a2a');
  if (tash) { g.fillStyle = '#120a08'; g.beginPath(); g.moveTo(-0.17, 0.25); g.quadraticCurveTo(0.02, 0.15, 0.21, 0.25); g.quadraticCurveTo(0.02, 0.235, -0.17, 0.25); g.fill(); }
  if (female) { el(-0.35, 0.2, 0.035, 0.06, '#f0c23a'); g.strokeStyle = '#f0c23a'; g.lineWidth = 0.03; g.beginPath(); g.arc(0.02, 0.48, 0.24, 0.35, 2.8); g.stroke(); }
  g.restore();
}
function strokes(g, x, y, w, h, r, cols, n) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); for (let i = 0; i < n; i++) { g.strokeStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.15 + r() * 0.35; g.lineWidth = 4 + r() * 26; g.lineCap = 'round'; const a = x + r() * w, b = y + r() * h; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + (r() - 0.5) * 160, b + (r() - 0.5) * 90, a + (r() - 0.5) * 260, b + (r() - 0.5) * 60); g.stroke(); } g.restore(); }
function title(g, s, x, y, size, mw, a, b) { for (let i = 9; i > 0; i--) text(g, s, x + i * 1.1, y + i * 1.2, size, mw, { weight: 800, fill: b }); text(g, s, x, y, size, mw, { weight: 800, fill: a, stroke: '#fff3c8', sw: 0.07 }); text(g, s, x, y, size, mw, { weight: 800, fill: a }); }

const FILMS = [
  { t: 'রিকশার রাজা', bg: ['#f2a51c', '#d8391c', '#7a1016'], a: '#ffe23a', b: '#3a0608', cast: [[0.40, 0.40, 0.33, { tash: true, cloth: '#1d5a9c' }], [0.76, 0.54, 0.20, { female: true, cloth: '#c41a5a', skin: '#d8a070' }], [0.15, 0.66, 0.15, { tash: true, skin: '#9a6238', cloth: '#1c1c1c' }]], prop: 'rickshaw' },
  { t: 'নদীর ওপারে', bg: ['#f6c35a', '#4a9aa4', '#123a5c'], a: '#ffffff', b: '#0a2036', cast: [[0.62, 0.36, 0.31, { female: true, skin: '#dba878', cloth: '#d8b21c' }], [0.27, 0.50, 0.23, { cloth: '#e8e2d0' }]], prop: 'boat' },
  { t: 'ঝড়ের রাতে', bg: ['#3b4a8c', '#1a1440', '#5c1030'], a: '#ff5a2a', b: '#14040a', cast: [[0.42, 0.40, 0.34, { tash: true, skin: '#a86a44', cloth: '#22242c', tint: '#4a6ae0' }], [0.80, 0.60, 0.18, { female: true, cloth: '#5a1c8c' }]], prop: 'bolt' },
  { t: 'সোনার নৌকা', bg: ['#fbe08a', '#e08a24', '#8a3a10'], a: '#c01418', b: '#fff0b8', cast: [[0.30, 0.42, 0.27, { cloth: '#2a7a3a' }], [0.70, 0.44, 0.26, { female: true, cloth: '#c8201c', skin: '#d69c6a' }]], prop: 'boat' },
  { t: 'প্রেমের শাপলা', bg: ['#f4a6c0', '#c43a7a', '#3a1a5c'], a: '#fff04a', b: '#5a0a34', cast: [[0.36, 0.38, 0.29, { female: true, cloth: '#1c8a6a', skin: '#dea878' }], [0.72, 0.46, 0.25, { cloth: '#d8d0b8' }]], prop: 'lily' },
];
function film(g, x, y, w, h, f, r) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const q = g.createLinearGradient(x, y, x, y + h); f.bg.forEach((c, i) => q.addColorStop(i / 2, c)); g.fillStyle = q; g.fillRect(x, y, w, h);
  strokes(g, x, y, w, h, r, [...f.bg, '#ffd86a', '#ffffff'], 60);
  const P = f.prop, by = y + h * 0.74;
  if (P === 'boat') { g.fillStyle = '#1c4a5c'; g.fillRect(x, by, w, h); g.fillStyle = '#2c160c'; g.beginPath(); g.moveTo(x + w * 0.1, by - 6); g.quadraticCurveTo(x + w * 0.5, by + h * 0.13, x + w * 0.92, by - 16); g.quadraticCurveTo(x + w * 0.5, by + h * 0.05, x + w * 0.1, by - 6); g.fill(); g.fillStyle = '#c8452a'; g.beginPath(); g.moveTo(x + w * 0.5, by - h * 0.14); g.lineTo(x + w * 0.72, by); g.lineTo(x + w * 0.5, by); g.fill(); }
  if (P === 'rickshaw') { g.strokeStyle = '#101010'; g.lineWidth = 5; for (const k of [0.68, 0.86]) { g.beginPath(); g.arc(x + w * k, y + h * 0.80, h * 0.06, 0, TAU); g.stroke(); } g.fillStyle = '#1d8a4a'; g.beginPath(); g.arc(x + w * 0.86, y + h * 0.72, h * 0.07, Math.PI, 0); g.fill(); }
  if (P === 'bolt') { g.strokeStyle = '#fff6c0'; g.lineWidth = 6; g.beginPath(); g.moveTo(x + w * 0.78, y); g.lineTo(x + w * 0.7, y + h * 0.15); g.lineTo(x + w * 0.8, y + h * 0.17); g.lineTo(x + w * 0.68, y + h * 0.36); g.stroke(); }
  if (P === 'lily') icon(g, 'flower', x + w * 0.5, y + h * 0.72, h * 0.3, '#fff4fa');
  for (const [cx, cy, s, o] of [...f.cast].reverse()) face(g, x + cx * w, y + cy * h, s * h * 0.86, o);
  strokes(g, x, y + h * 0.7, w, h * 0.3, r, [f.bg[2], f.bg[1]], 26);
  title(g, f.t, x + w / 2, y + h * 0.84, h * 0.17, w * 0.9, f.a, f.b);
  text(g, 'আসিতেছে', x + w * 0.5, y + h * 0.955, h * 0.055, w * 0.6, { fill: '#fff', weight: 700 });
  age(g, x, y, w, h, r, 1.3); g.restore();
}

const BOARDS = [
  (g, x, y, w, h) => { // phone company
    const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#0f5fc0'); q.addColorStop(1, '#0a2a72'); g.fillStyle = q; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 1; i < 6; i++) { g.lineWidth = 12 - i; g.beginPath(); g.arc(x + w * 0.79, y + h * 0.42, i * 52, -2.3, -0.8); g.stroke(); }
    g.save(); g.translate(x + w * 0.79, y + h * 0.56); g.rotate(0.12); g.fillStyle = '#0a0c12'; g.beginPath(); g.roundRect(-74, -150, 148, 300, 20); g.fill(); const s = g.createLinearGradient(0, -140, 0, 140); s.addColorStop(0, '#ffd34a'); s.addColorStop(1, '#ff6a3a'); g.fillStyle = s; g.fillRect(-64, -132, 128, 262); face(g, 0, 0, 92, { female: true, cloth: '#0e8a5a', skin: '#d9a473' }); g.restore();
    text(g, 'কথা টেলিকম', x + 48, y + h * 0.27, 104, w * 0.56, { align: 'left', weight: 800 }); text(g, 'কথা হোক অফুরান', x + 48, y + h * 0.55, 76, w * 0.56, { align: 'left', fill: '#ffe04a' }); text(g, 'সারা দেশে ৫০ পয়সা মিনিট', x + 48, y + h * 0.78, 48, w * 0.54, { align: 'left', weight: 600 });
  },
  (g, x, y, w, h, r) => { // biscuits
    g.fillStyle = '#d9241c'; g.fillRect(x, y, w, h); g.fillStyle = '#ffcf2a'; for (let i = 0; i < 18; i++) { g.save(); g.translate(x + w * 0.76, y + h * 0.5); g.rotate(i * TAU / 18); g.globalAlpha = 0.28; g.beginPath(); g.moveTo(0, 0); g.lineTo(700, -60); g.lineTo(700, 60); g.fill(); g.restore(); }
    for (const [a, b, s] of [[0.66, 0.68, 78], [0.86, 0.70, 84], [0.76, 0.42, 96]]) { const cx = x + w * a, cy = y + h * b; g.fillStyle = '#8a4a16'; g.beginPath(); g.arc(cx + 5, cy + 8, s, 0, TAU); g.fill(); const q = g.createRadialGradient(cx - s * 0.3, cy - s * 0.3, 4, cx, cy, s); q.addColorStop(0, '#f8cf84'); q.addColorStop(1, '#c9822f'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, s, 0, TAU); g.fill(); g.strokeStyle = '#a9641f'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, s * 0.8, 0, TAU); g.stroke(); g.fillStyle = '#93521a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(cx + Math.cos(i * 2.4) * s * 0.2 * Math.sqrt(i), cy + Math.sin(i * 2.4) * s * 0.2 * Math.sqrt(i), s * 0.05, 0, TAU); g.fill(); } }
    title(g, 'মচমচ বিস্কুট', x + w * 0.29, y + h * 0.36, 128, w * 0.5, '#ffffff', '#6a0a08'); text(g, 'এক কামড়েই মচমচ!', x + w * 0.29, y + h * 0.72, 66, w * 0.48, { fill: '#ffe24a', weight: 800 }); void r;
  },
  (g, x, y, w, h, r) => { // tea
    const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, '#dbe6c4'); q.addColorStop(0.5, '#7fae4c'); q.addColorStop(1, '#255a22'); g.fillStyle = q; g.fillRect(x, y, w, h);
    for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(20,${70 + k * 8},24,.55)`; g.lineWidth = 16; g.beginPath(); for (let i = 0; i <= 20; i++) g.lineTo(x + (i / 20) * w, y + h * (0.52 + k * 0.075) + Math.sin(i * 0.8 + k) * 12); g.stroke(); }
    const cx = x + w * 0.80, cy = y + h * 0.55; g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(cx, cy + 118, 170, 26, 0, 0, TAU); g.fill(); g.fillStyle = '#f7f3ea'; g.beginPath(); g.ellipse(cx, cy + 106, 158, 28, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(cx - 118, cy - 40); g.quadraticCurveTo(cx - 100, cy + 104, cx, cy + 106); g.quadraticCurveTo(cx + 100, cy + 104, cx + 118, cy - 40); g.fill(); g.strokeStyle = '#f7f3ea'; g.lineWidth = 18; g.beginPath(); g.arc(cx + 124, cy + 14, 36, -1.5, 1.7); g.stroke(); g.fillStyle = '#a8511a'; g.beginPath(); g.ellipse(cx, cy - 40, 112, 24, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 10; for (const i of [-40, 0, 40]) { g.beginPath(); g.moveTo(cx + i, cy - 66); g.bezierCurveTo(cx + i - 40, cy - 110, cx + i + 40, cy - 140, cx + i, cy - 186); g.stroke(); }
    title(g, 'সবুজপাতা চা', x + w * 0.31, y + h * 0.34, 130, w * 0.54, '#0b4a1e', '#f6f2d4'); text(g, 'এক কাপেই চনমনে সকাল', x + w * 0.31, y + h * 0.72, 62, w * 0.52, { fill: '#ffffff', stroke: '#143a14', weight: 700 }); void r;
  },
  (g, x, y, w, h) => { // cement
    g.fillStyle = '#e9e2d0'; g.fillRect(x, y, w, h); g.fillStyle = '#c4581c'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + h * 0.72); g.lineTo(x + w, y + h * 0.5); g.lineTo(x + w, y + h); g.fill();
    const bx = x + w * 0.71, by = y + h * 0.13; g.fillStyle = '#8d8a80'; g.beginPath(); g.roundRect(bx, by, 230, 292, 22); g.fill(); const s = g.createLinearGradient(bx, 0, bx + 230, 0); s.addColorStop(0, 'rgba(0,0,0,.35)'); s.addColorStop(0.4, 'rgba(255,255,255,.25)'); s.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = s; g.fill(); g.fillStyle = '#1d3b6b'; g.fillRect(bx + 14, by + 70, 202, 120); text(g, 'বজ্রমুঠি', bx + 115, by + 118, 62, 180, { weight: 800, fill: '#ffd23a' }); text(g, '৫০ কেজি', bx + 115, by + 166, 34, 160, { weight: 600 });
    title(g, 'বজ্রমুঠি সিমেন্ট', x + w * 0.34, y + h * 0.34, 126, w * 0.6, '#1d3b6b', '#f6c23a'); text(g, 'ভিত হোক মজবুত', x + w * 0.34, y + h * 0.78, 74, w * 0.56, { weight: 800, fill: '#fff', stroke: '#5a2206' });
  },
  (g, x, y, w, h, r) => { // soap
    const q = g.createRadialGradient(x + w * 0.7, y + h * 0.4, 20, x + w * 0.6, y + h * 0.5, w * 0.8); q.addColorStop(0, '#fff6f0'); q.addColorStop(0.5, '#f4b8c8'); q.addColorStop(1, '#c0567e'); g.fillStyle = q; g.fillRect(x, y, w, h);
    for (let i = 0; i < 26; i++) { const cx = x + r() * w, cy = y + r() * h, s = 10 + r() * 30; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, s, 0, TAU); g.stroke(); }
    face(g, x + w * 0.82, y + h * 0.44, 190, { female: true, cloth: '#f7f2ec', skin: '#e0ad82' }); g.fillStyle = '#fbfbf4'; g.beginPath(); g.roundRect(x + w * 0.50, y + h * 0.63, 190, 104, 40); g.fill(); g.strokeStyle = '#d98aa6'; g.lineWidth = 5; g.stroke(); text(g, 'শিউলি', x + w * 0.50 + 95, y + h * 0.63 + 54, 46, 150, { fill: '#c23a6a', weight: 800 });
    for (const [a, b] of [[0.47, 0.86], [0.72, 0.9], [0.44, 0.7]]) { icon(g, 'flower', x + w * a, y + h * b, 74, '#ffffff'); g.fillStyle = '#e8661c'; g.beginPath(); g.arc(x + w * a, y + h * b, 9, 0, TAU); g.fill(); }
    title(g, 'শিউলি সাবান', x + w * 0.28, y + h * 0.30, 116, w * 0.5, '#a81a4e', '#ffffff'); text(g, 'ফুলের কোমল ছোঁয়া', x + w * 0.24, y + h * 0.62, 60, w * 0.42, { fill: '#7a1238', weight: 700 });
  },
  (g, x, y, w, h, r) => { // film
    const f = FILMS[1], q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#f6b63a'); q.addColorStop(0.5, '#cf4a24'); q.addColorStop(1, '#1c2f5c'); g.fillStyle = q; g.fillRect(x, y, w, h); strokes(g, x, y, w, h, r, ['#ffd86a', '#ff8a3a', '#7a1a1a', '#23467a'], 90);
    face(g, x + w * 0.17, y + h * 0.46, 200, { tash: true, cloth: '#234a8c' }); face(g, x + w * 0.85, y + h * 0.45, 190, { female: true, cloth: '#c41a4a', skin: '#dba878', turn: -1 }); title(g, f.t, x + w * 0.51, y + h * 0.42, 150, w * 0.46, '#fff04a', '#3a0608'); text(g, 'চিত্রবাণী সিনেমায় চলিতেছে', x + w * 0.51, y + h * 0.80, 50, w * 0.44, { fill: '#fff' });
  },
];

const ROADSIGN = [
  ['সোনাপুর শহর', 'SONAPUR TOWN', '১ কি.মি.'], ['সোনাপুর বাজার', 'SONAPUR BAZAR', '১ কি.মি.'], ['বাঁশবাগান', 'BASHBAGAN', '১ কি.মি.'], ['স্বাগতম, সোনাপুর পৌরসভা', 'WELCOME TO SONAPUR TOWN', ''],
];
const SMALL = [['বাস স্টপ', '#123f7a', '#fff'], ['ট্রাফিক পুলিশ', '#14284e', '#fff']];

/** Draws both atlases. Returns textures and lookups for UV rectangles. */
export function drawAtlases(q) {
  const k = q.texScale, S = 2048;
  const signs = canvasTexture(S * k, S * k, (g) => {
    g.scale(k, k); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    const slot = (i) => [(i % 4) * 512, Math.floor(i / 4) * 128];
    SHOPS.forEach((d, i) => { const [x, y] = slot(i); g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); shopSign(g, x, y, 512, 128, d, makeRng(i * 71 + 5), i); g.restore(); });
    VERT.forEach(([parts, bg, fg], i) => {
      const [x, y] = slot(40 + i);
      g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); g.transform(0, 1, -1, 0, x + 512, y); // draw upright in a 128 x 512 space
      g.fillStyle = bg; g.fillRect(0, 0, 128, 512); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(7, 7, 114, 498);
      const st = 440 / parts.length; parts.forEach((p, j) => text(g, p, 64, 40 + st * (j + 0.5), Math.min(92, st * 0.8), 100, { weight: 800, fill: fg })); age(g, 0, 0, 128, 512, makeRng(i + 900), 1); g.restore();
    });
    WIDE.forEach(([bn, en, bg, fg], i) => {
      const x = (i % 2) * 1024, y = (12 + (i >> 1)) * 128; g.fillStyle = bg; g.fillRect(x, y, 1024, 128); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 1010, 114);
      text(g, bn, x + 512, y + 58, 66, 900, { weight: 800, fill: fg }); text(g, en, x + 512, y + 105, 24, 800, { weight: 700, fill: fg }); age(g, x, y, 1024, 128, makeRng(i + 60), 0.8);
    });
    const [ux, uy] = slot(47); g.fillStyle = '#ffffff'; g.fillRect(ux, uy, 512, 128); // plain white, for cloth and lamps
    SMALL.forEach(([t, bg, fg], i) => { const x = ux + 128 + i * 192; g.fillStyle = bg; g.fillRect(x, uy, 192, 128); text(g, t, x + 96, uy + 66, 60, 170, { weight: 800, fill: fg }); age(g, x, uy, 192, 128, makeRng(i + 33), 0.7); });
  }, { aniso: q.aniso });
  const art = canvasTexture(S * k, S * k, (g) => {
    g.scale(k, k); g.fillStyle = '#777'; g.fillRect(0, 0, S, S);
    BOARDS.forEach((f, i) => { const x = (i % 2) * 1024, y = Math.floor(i / 2) * 400, r = makeRng(i * 13 + 3); g.save(); g.beginPath(); g.rect(x, y, 1024, 400); g.clip(); f(g, x, y, 1024, 400, r); age(g, x, y, 1024, 400, r, 1.2); g.restore(); });
    FILMS.forEach((f, i) => film(g, i * 409, 1200, 409, 512, f, makeRng(i * 7 + 2)));
    ROADSIGN.forEach(([bn, en, km], i) => { const x = i * 512, y = 1712; g.fillStyle = '#0c5a3a'; g.fillRect(x, y, 512, 168); g.strokeStyle = '#eef0e6'; g.lineWidth = 6; g.strokeRect(x + 9, y + 9, 494, 150); const m = km ? 306 : 460, cx = km ? x + 24 : x + 256, al = km ? 'left' : 'center'; text(g, bn, cx, y + 62, 72, m, { align: al, weight: 700, fill: '#f4f4ea' }); text(g, en, cx, y + 126, 36, m, { align: al, weight: 700, fill: '#f4f4ea' }); if (km) text(g, km, x + 486, y + 88, 46, 116, { align: 'right', weight: 700, fill: '#f4f4ea' }); age(g, x, y, 512, 168, makeRng(i + 70), 0.8); });
    // Warning boards and small wall posters.
    const y = 1880, tri = (x, draw) => { g.fillStyle = '#d8d4c6'; g.fillRect(x, y, 168, 168); g.lineJoin = 'round'; g.fillStyle = '#f2efe2'; g.strokeStyle = '#b3161a'; g.lineWidth = 16; g.beginPath(); g.moveTo(x + 84, y + 18); g.lineTo(x + 154, y + 146); g.lineTo(x + 14, y + 146); g.closePath(); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle = '#141414'; draw(x); age(g, x, y, 168, 168, makeRng(x), 0.7); };
    tri(0, (x) => { g.lineWidth = 11; g.beginPath(); g.moveTo(x + 76, y + 132); g.quadraticCurveTo(x + 78, y + 92, x + 100, y + 74); g.stroke(); });
    tri(168, (x) => { g.fillRect(x + 78, y + 66, 13, 44); g.fillRect(x + 78, y + 118, 13, 13); });
    g.fillStyle = '#d8d4c6'; g.fillRect(336, y, 168, 168); g.fillStyle = '#f2efe2'; g.beginPath(); g.arc(420, y + 84, 70, 0, TAU); g.fill(); g.strokeStyle = '#b3161a'; g.lineWidth = 15; g.stroke(); text(g, '৪০', 420, y + 90, 78, 100, { weight: 800, fill: '#141414' }); age(g, 336, y, 168, 168, makeRng(88), 0.7);
    g.fillStyle = '#e8c21c'; g.fillRect(504, y, 520, 168); text(g, 'ধীরে চলুন, সামনে বাজার', 764, y + 62, 64, 480, { weight: 800, fill: '#141414' }); text(g, 'জীবনের মূল্য সময়ের চেয়ে বেশি', 764, y + 124, 38, 470, { weight: 600, fill: '#141414' }); age(g, 504, y, 520, 168, makeRng(55), 1);
    const PO = [['পড়াতে চাই', '#f4f1e6', '#141414'], ['বাসা ভাড়া', '#f2dc4a', '#a01418'], ['রক্ত দিন জীবন বাঁচান', '#b8141c', '#ffffff'], ['ভর্তি চলছে', '#1a5aa8', '#ffee5a'], ['কৃষি মেলা', '#2a7a34', '#fff6c8'], ['নাট্য উৎসব', '#4a1c6a', '#ffd84a'], ['বইমেলা', '#c8501c', '#ffffff'], ['ফুটবল টুর্নামেন্ট', '#eee8d6', '#0c5a2c']];
    PO.forEach(([t, bg, fg], i) => { const x = 1024 + i * 128, r = makeRng(i + 400); g.fillStyle = bg; g.fillRect(x, y, 128, 168); const ws = t.split(' '), n = ws.length; ws.forEach((w, j) => text(g, w, x + 64, y + 28 + ((j + 0.5) * 84) / n, Math.min(46, 100 / n), 112, { weight: 800, fill: fg })); g.fillStyle = fg; g.globalAlpha = 0.6; for (let j = 0; j < 4; j++) g.fillRect(x + 16, y + 118 + j * 10, 96 * (0.5 + r() * 0.5), 3.4); g.globalAlpha = 1; age(g, x, y, 128, 168, r, 1); });
  }, { aniso: q.aniso });
  const R = (x, y, w, h, p = 2) => [(x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S];
  return {
    signs, art, white: [(3 * 512 + 40) / S, 1 - (11 * 128 + 64) / S],
    shop: (i) => R((i % 4) * 512, Math.floor(i / 4) * 128, 512, 128), vert: (i) => R((i % 4) * 512, 1280 + Math.floor(i / 4) * 128, 512, 128), vertCount: VERT.length,
    wide: (i) => R((i % 2) * 1024, (12 + (i >> 1)) * 128, 1024, 128),
    busStop: R(3 * 512 + 128, 11 * 128, 192, 128), police: R(3 * 512 + 320, 11 * 128, 192, 128),
    board: (i) => R((i % 2) * 1024, Math.floor(i / 2) * 400, 1024, 400), film: (i) => R(i * 409, 1200, 409, 512), filmCount: FILMS.length,
    road: (i) => R(i * 512, 1712, 512, 168), warn: (i) => R(i * 168, 1880, 168, 168), slow: R(504, 1880, 520, 168), poster: (i) => R(1024 + i * 128, 1880, 128, 168),
  };
}
