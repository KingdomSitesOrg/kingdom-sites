// Everything hand-painted or printed in the bazar: signboards, posters, sack
// prints and the fronts of packets on the shelves. Drawn once into one canvas
// atlas with ordinary system fonts.

import * as THREE from 'three';
import { rgb } from './bazar-kit.js';

const SANS = '"Noto Sans Bengali","Kohinoor Bangla","Bangla Sangam MN","Nirmala UI","SolaimanLipi","Vrinda",FreeSans,sans-serif';
const SERIF = '"Noto Serif Bengali","Bangla MN","Shonar Bangla","Tiro Bangla","Nirmala UI","Vrinda",FreeSerif,serif';

// [trade, name, small print, style, icon]
const BOARDS = [
  ['pharmacy', 'শেফালী ফার্মেসি', 'সকল প্রকার ঔষধ পাওয়া যায়', 'green', 'cross'],
  ['pharmacy', 'নিরাময় মেডিকেল হল', 'প্রোঃ মোঃ রহিম মিয়া', 'white', 'cross'],
  ['mobile', 'টুনটুনি টেলিকম', 'মোবাইল সার্ভিসিং • রিচার্জ • মেমোরি লোড', 'print', 'phone'],
  ['mobile', 'তিন তারা মোবাইল', 'মোবাইল সার্ভিসিং ও এক্সেসরিজ', 'blue', 'phone'],
  ['cloth', 'রংধনু বস্ত্রালয়', 'শাড়ি • লুঙ্গি • থ্রি-পিস • গামছা', 'red', 'saree'],
  ['cloth', 'নকশী শাড়ি ঘর', 'পাইকারি ও খুচরা বিক্রেতা', 'maroon', 'saree'],
  ['sweets', 'মধুমুখ মিষ্টান্ন ভাণ্ডার', 'দই • রসগোল্লা • চমচম • জিলাপি', 'yellow', 'pot'],
  ['sweets', 'আদি সোনাপুর মিষ্টিঘর', 'খাঁটি দুধের ছানার মিষ্টি', 'white', 'pot'],
  ['hardware', 'পাকাবাড়ি হার্ডওয়্যার', 'রড • সিমেন্ট • রং • স্যানিটারি', 'blue', 'hammer'],
  ['hardware', 'লোহালক্কড় স্টোর', 'তালা • কব্জা • পেরেক • তার', 'yellow', 'hammer'],
  ['seeds', 'সবুজ মাঠ বীজ ভাণ্ডার', 'সার • বীজ • কীটনাশক', 'green', 'leaf'],
  ['seeds', 'চাষীর হাসি ট্রেডার্স', 'সার ও বীজ বিক্রেতা', 'paintedwhite', 'leaf'],
  ['tailor', 'সুঁই সুতা টেইলার্স', 'শার্ট • প্যান্ট • পাঞ্জাবি • ব্লাউজ', 'print', 'scissors'],
  ['books', 'আলোর পাতা লাইব্রেরি', 'বই • খাতা • কলম • কাগজ', 'blue', 'book'],
  ['rice', 'সোনালী ধান চাউল আড়ত', 'চাউল • ডাল • আটা', 'yellow', 'grain'],
  ['rice', 'মেসার্স নবান্ন চাউল ঘর', 'পাইকারি ও খুচরা', 'paintedwhite', 'grain'],
  ['hotel', 'হোটেল ভাতঘর', 'ভাত • মাছ • মাংস • ভর্তা', 'red', 'bowl'],
  ['hotel', 'পেটপুরে হোটেল এন্ড রেস্টুরেন্ট', 'সকালের নাস্তা • দুপুরের খাবার', 'print', 'bowl'],
  ['tea', 'মামার চা ঘর', 'চা • পান • বিস্কুট • কলা', 'paintedwhite', 'cup'],
  ['tea', 'আড্ডা টি স্টল', 'গরম দুধ চা • মালাই চা', 'green', 'cup'],
  ['tea', 'গরম চা', 'রং চা • দুধ চা • আদা চা', 'red', 'cup'],
  ['jewellery', 'রূপকথা জুয়েলার্স', 'স্বর্ণ ও রৌপ্যের গহনা', 'black', 'ring'],
  ['studio', 'স্মৃতিছবি স্টুডিও', 'ছবি তোলা • ছবি বাঁধাই • ফটোকপি', 'print', 'camera'],
  ['grocery', 'পাঁচমিশালী মুদি ভাণ্ডার', 'চাল • ডাল • তেল • মসলা', 'red', 'bag'],
  ['grocery', 'ঝিলিক ভ্যারাইটি স্টোর', 'মুদি ও মনোহারী', 'print', 'bag'],
  ['grocery', 'ভাই বোন স্টোর', 'এখানে সব পাওয়া যায়', 'green', 'bag'],
  ['plastics', 'রঙিন প্লাস্টিক হাউস', 'বালতি • জগ • চেয়ার • টুল', 'yellow', 'bucket'],
  ['pots', 'ঝকঝকে ক্রোকারিজ', 'হাঁড়ি • পাতিল • কলসি • বাসন', 'maroon', 'pot'],
  ['shoes', 'পায়ে পায়ে সু স্টোর', 'জুতা • স্যান্ডেল • কেডস', 'black', 'shoe'],
  ['fruit', 'টাটকা ফল ভাণ্ডার', 'কমলা • আপেল • আঙুর • কলা', 'green', 'fruit'],
  ['fruit', 'মৌসুমী ফলের দোকান', 'দেশি বিদেশি ফল', 'print', 'fruit'],
  ['cycle', 'দুই চাকা সাইকেল স্টোর', 'সাইকেল • রিকশার পার্টস • টায়ার', 'blue', 'wheel'],
  ['gas', 'আগুনপাখি গ্যাস হাউস', 'এল.পি. গ্যাস সিলিন্ডার পাওয়া যায়', 'red', 'flame'],
  ['salon', 'পরিপাটি হেয়ার ড্রেসার', 'চুল • দাড়ি • সেভ', 'blue', 'scissors'],
  ['electric', 'বিজলি ইলেকট্রিক', 'ফ্যান • লাইট • তার • সুইচ', 'yellow', 'bulb'],
  ['poultry', 'খামার পোল্ট্রি ঘর', 'দেশি ও ব্রয়লার মুরগি • ডিম', 'white', 'egg'],
  // Places
  ['gate', 'সোনাপুর হাট', 'হাটবার: শনিবার ও মঙ্গলবার', 'gate', null],
  ['garage', 'রিকশা গ্যারেজ', 'মেরামত • রং • ঝালাই • ব্যাটারি', 'rickshaw', 'wheel'],
  ['busstand', 'সোনাপুর বাস স্ট্যান্ড', 'আপনার যাত্রা শুভ হোক', 'blue', 'bus'],
  ['ticket', 'টিকিট কাউন্টার', 'ঢাকা • বগুড়া • রংপুর • সিলেট', 'yellow', 'bus'],
  ['pump', 'সোনাপুর ফিলিং স্টেশন', 'ডিজেল • অকটেন • পেট্রোল', 'pump', null],
  ['mosque', 'সোনাপুর বাজার জামে মসজিদ', 'স্থাপিত: ১৩৮২ বঙ্গাব্দ', 'mosque', null],
  ['banner', 'শুভ হালখাতা', 'সকল ক্রেতাকে নিমন্ত্রণ', 'print', null],
  ['banner', 'শীতবস্ত্র মেলা', 'বিশাল মূল্যহ্রাস • মাত্র ৭ দিন', 'red', null],
];

const POSTERS = [
  ['ফুটবল', 'টুর্নামেন্ট', 'সোনাপুর মাঠ', '#1d6b3a', '#ffe24a'], ['শীতের', 'পিঠা উৎসব', '২৫ পৌষ', '#8a2a1c', '#ffd88a'],
  ['ভর্তি', 'চলছে', 'সোনাপুর বিদ্যানিকেতন', '#17427e', '#ffffff'], ['যাত্রাপালা', 'রূপবান', 'রাত ৮টা', '#5a1650', '#ffc93c'],
  ['রক্ত দিন', 'জীবন বাঁচান', 'স্বেচ্ছায় রক্তদান', '#b3211c', '#ffffff'], ['গাছ লাগান', 'পরিবেশ বাঁচান', 'সবুজ সোনাপুর', '#2d7a2f', '#f4ffd8'],
  ['নৌকা', 'বাইচ', 'সোনাপুর ঘাট', '#0f5e78', '#fff3b0'], ['কম্পিউটার', 'প্রশিক্ষণ', 'সনদ দেওয়া হয়', '#d8691a', '#fffbe8'],
];

const STYLE = {
  green: { bg: ['#0d6a3c', '#0a5230'], fg: '#fff6cf', edge: '#063018', small: '#ffd23f', border: '#f2d13c' },
  white: { bg: ['#f4f1e6', '#e0dac8'], fg: '#0c7a43', edge: '#ffffff', small: '#b5241b', border: '#0c7a43' },
  paintedwhite: { bg: ['#ece5d2', '#dcd3ba'], fg: '#1f3f9b', edge: '#cfc6ad', small: '#b0261c', border: '#b0261c' },
  print: { bg: ['#ffd21f', '#e23b1d'], fg: '#ffffff', edge: '#8c0f12', small: '#fff29a', border: '#ffffff' },
  blue: { bg: ['#1b4f9e', '#12336e'], fg: '#ffffff', edge: '#091d45', small: '#ffd94a', border: '#e8eef8' },
  red: { bg: ['#c22a1f', '#8f1712'], fg: '#ffe352', edge: '#4d0907', small: '#ffffff', border: '#ffe352' },
  maroon: { bg: ['#6d1431', '#470a1f'], fg: '#ffd98a', edge: '#220410', small: '#f7eee0', border: '#d9a441' },
  yellow: { bg: ['#f3c21b', '#e09e12'], fg: '#a4170f', edge: '#fff4bd', small: '#143c7a', border: '#a4170f' },
  black: { bg: ['#1d1a1c', '#0d0b0c'], fg: '#f0c75a', edge: '#5d3f10', small: '#efe7d6', border: '#c99b36' },
  gate: { bg: ['#0f6b45', '#0a4c31'], fg: '#ffffff', edge: '#05281a', small: '#ffdf5e', border: '#ffffff' },
  rickshaw: { bg: ['#e6386a', '#f0a21c'], fg: '#fff9d8', edge: '#231a6a', small: '#ffffff', border: '#1f8f62' },
  pump: { bg: ['#ffffff', '#e8e8e4'], fg: '#c7241d', edge: '#e8e8e4', small: '#12407c', border: '#12407c' },
  mosque: { bg: ['#f6f6ee', '#e6ebdf'], fg: '#0b6b45', edge: '#ffffff', small: '#0b6b45', border: '#0b6b45' },
};

export function createSigns(ctx) {
  const S = 2048, k = ctx.q.texScale < 1 ? 0.5 : 1;
  const cv = document.createElement('canvas'); cv.width = cv.height = S * k;
  const g = cv.getContext('2d'); g.scale(k, k); g.fillStyle = '#b9b2a0'; g.fillRect(0, 0, S, S);
  let seed = 20231; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pick = (a) => a[Math.floor(R() * a.length)];
  const uv = (x, y, w, h, e = 1.2) => [(x + e) / S, 1 - (y + h - e) / S, (x + w - e) / S, 1 - (y + e) / S];
  const cell = (x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const text = (t, x, y, size, maxW, { font = SANS, weight = 700, fill = '#fff', stroke, lw = 0, shadow, align = 'center' } = {}) => {
    g.textAlign = align; g.textBaseline = 'middle';
    let s = size; g.font = `${weight} ${s}px ${font}`; const w = g.measureText(t).width;
    if (w > maxW) { s *= maxW / w; g.font = `${weight} ${s}px ${font}`; }
    if (shadow) { g.fillStyle = shadow; for (let i = 4; i > 0; i--) g.fillText(t, x + i * 0.8, y + i * 0.9); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.strokeText(t, x, y); }
    g.fillStyle = fill; g.fillText(t, x, y);
    return s;
  };
  // Sun-bleached patches, drips, scratches and rusty nail holes.
  const wear = (w, h, amt = 1) => {
    for (let i = 0; i < 10 * amt; i++) { const x = R() * w, y = R() * h, r = 14 + R() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r); const c = pick(['255,246,220', '120,92,60', '90,72,50', '235,226,200']); gr.addColorStop(0, `rgba(${c},${0.07 + R() * 0.12})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 16 * amt; i++) { const x = R() * w, l = 10 + R() * h * 0.7; g.fillStyle = `rgba(74,50,30,${0.05 + R() * 0.13})`; g.fillRect(x, 0, 1 + R() * 2.5, l); }
    for (let i = 0; i < 26 * amt; i++) { g.fillStyle = `rgba(${pick(['110,70,42', '200,194,180', '60,48,38'])},${0.3 + R() * 0.4})`; g.beginPath(); g.ellipse(R() * w, R() * h, 0.6 + R() * 2.6, 0.6 + R() * 1.6, R() * 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(70,40,20,.7)'; for (const [x, y] of [[6, 6], [w - 6, 6], [6, h - 6], [w - 6, h - 6]]) { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
  };

  const ICON = {
    cross: (c) => { g.fillStyle = c; g.fillRect(-9, -26, 18, 52); g.fillRect(-26, -9, 52, 18); },
    phone: () => { g.fillStyle = '#15181d'; round(-15, -28, 30, 56, 5); g.fill(); g.fillStyle = '#7fd0f0'; g.fillRect(-12, -22, 24, 40); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 23, 2.4, 0, 7); g.fill(); },
    saree: () => { for (let i = 0; i < 5; i++) { g.fillStyle = ['#e23c6a', '#f1b92b', '#2a9a68', '#3159b8', '#8a2c86'][i]; g.fillRect(-26, -24 + i * 10, 52, 8.5); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-26, -19 + i * 10, 52, 1.2); } },
    pot: () => { g.fillStyle = '#c56a34'; g.beginPath(); g.ellipse(0, 6, 25, 20, 0, 0, 7); g.fill(); g.fillStyle = '#e6a06a'; g.fillRect(-16, -18, 32, 7); g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(0, -18, 15, 5, 0, 0, 7); g.fill(); },
    hammer: () => { g.save(); g.rotate(-0.7); g.fillStyle = '#c58a4c'; g.fillRect(-4, -14, 8, 44); g.fillStyle = '#cfd4d8'; g.fillRect(-18, -28, 36, 14); g.restore(); },
    leaf: () => { g.fillStyle = '#7fd14a'; for (const a of [-0.7, 0, 0.7]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(-13, -4, 0, -28); g.quadraticCurveTo(13, -4, 0, 26); g.fill(); g.restore(); } },
    scissors: () => { g.strokeStyle = '#f3f3f3'; g.lineWidth = 5; g.beginPath(); g.moveTo(-18, -26); g.lineTo(12, 12); g.moveTo(18, -26); g.lineTo(-12, 12); g.stroke(); g.lineWidth = 4; for (const x of [-15, 15]) { g.beginPath(); g.arc(x, 19, 8, 0, 7); g.stroke(); } },
    book: () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -16); g.lineTo(-27, -22); g.lineTo(-27, 16); g.lineTo(0, 22); g.lineTo(27, 16); g.lineTo(27, -22); g.closePath(); g.fill(); g.strokeStyle = '#6b7a94'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-23, -14 + i * 6); g.lineTo(-4, -9 + i * 6); g.moveTo(23, -14 + i * 6); g.lineTo(4, -9 + i * 6); g.stroke(); } },
    grain: () => { g.strokeStyle = '#7b5a12'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-4, 28); g.quadraticCurveTo(-2, 0, 8, -26); g.stroke(); g.fillStyle = '#b7791a'; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(2 + i * 0.9 + s * 6, 8 - i * 5, 3, 6, s * 0.6, 0, 7); g.fill(); } },
    bowl: () => { g.fillStyle = '#fbfbf6'; g.beginPath(); g.ellipse(0, -5, 26, 13, 0, Math.PI, 0); g.fill(); g.fillStyle = '#d9e4ee'; g.beginPath(); g.arc(0, -4, 27, 0, Math.PI); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; for (const x of [-9, 0, 9]) { g.beginPath(); g.moveTo(x, -20); g.quadraticCurveTo(x + 5, -26, x, -32); g.stroke(); } },
    cup: () => { g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.moveTo(-17, -16); g.lineTo(17, -16); g.lineTo(12, 22); g.lineTo(-12, 22); g.fill(); g.fillStyle = '#a5602c'; g.beginPath(); g.moveTo(-15, -8); g.lineTo(15, -8); g.lineTo(11.5, 19); g.lineTo(-11.5, 19); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(18, 0, 7, -1.5, 1.5); g.stroke(); },
    ring: () => { g.strokeStyle = '#f0c75a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 8, 17, 0, 7); g.stroke(); g.fillStyle = '#dff3ff'; g.beginPath(); g.moveTo(-10, -18); g.lineTo(10, -18); g.lineTo(0, -4); g.fill(); },
    camera: () => { g.fillStyle = '#1c1e22'; round(-27, -16, 54, 36, 5); g.fill(); g.fillRect(-10, -24, 20, 9); g.fillStyle = '#9fc8dd'; g.beginPath(); g.arc(0, 2, 12, 0, 7); g.fill(); g.fillStyle = '#22313c'; g.beginPath(); g.arc(0, 2, 6, 0, 7); g.fill(); },
    bag: () => { g.fillStyle = '#d9b57a'; g.beginPath(); g.moveTo(-20, 26); g.lineTo(-16, -14); g.lineTo(16, -14); g.lineTo(20, 26); g.fill(); g.fillStyle = '#c23a24'; g.fillRect(-13, 0, 26, 12); g.fillStyle = '#fff2d0'; g.beginPath(); g.ellipse(0, -16, 17, 7, 0, 0, 7); g.fill(); },
    bucket: () => { g.fillStyle = '#d32f2f'; g.beginPath(); g.moveTo(-22, -14); g.lineTo(22, -14); g.lineTo(16, 24); g.lineTo(-16, 24); g.fill(); g.strokeStyle = '#444'; g.lineWidth = 2; g.beginPath(); g.arc(0, -13, 21, Math.PI, 0); g.stroke(); },
    shoe: () => { g.fillStyle = '#e8e2d2'; g.beginPath(); g.moveTo(-26, 12); g.lineTo(-24, -10); g.lineTo(-6, -10); g.quadraticCurveTo(6, 2, 24, 4); g.quadraticCurveTo(29, 8, 27, 14); g.lineTo(-26, 14); g.fill(); g.fillStyle = '#c0392b'; g.fillRect(-26, 12, 54, 5); },
    fruit: () => { g.fillStyle = '#f08a1d'; g.beginPath(); g.arc(-10, 6, 16, 0, 7); g.fill(); g.fillStyle = '#d3261f'; g.beginPath(); g.arc(12, 8, 14, 0, 7); g.fill(); g.fillStyle = '#5fae3a'; g.beginPath(); g.ellipse(2, -14, 14, 5, -0.5, 0, 7); g.fill(); },
    wheel: () => { g.strokeStyle = '#17181a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); g.strokeStyle = '#e8e8e8'; g.lineWidth = 1.4; for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 22, Math.sin(a) * 22); g.stroke(); } },
    flame: () => { g.fillStyle = '#ffb21e'; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(24, 0, 13, 20); g.quadraticCurveTo(0, 32, -13, 20); g.quadraticCurveTo(-22, 2, 0, -30); g.fill(); g.fillStyle = '#fff1a8'; g.beginPath(); g.ellipse(0, 14, 7, 11, 0, 0, 7); g.fill(); },
    bulb: () => { g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(0, -6, 18, 0, 7); g.fill(); g.fillStyle = '#7a7a7a'; g.fillRect(-7, 12, 14, 13); g.strokeStyle = '#c7241d'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.moveTo(Math.cos(a) * 23, -6 + Math.sin(a) * 23); g.lineTo(Math.cos(a) * 30, -6 + Math.sin(a) * 30); g.stroke(); } },
    egg: () => { g.fillStyle = '#c9763c'; g.beginPath(); g.ellipse(-2, 2, 20, 15, 0, 0, 7); g.fill(); g.beginPath(); g.arc(16, -14, 9, 0, 7); g.fill(); g.fillStyle = '#c7241d'; g.beginPath(); g.arc(16, -24, 5, 0, 7); g.fill(); g.fillStyle = '#e8a51c'; g.beginPath(); g.moveTo(24, -15); g.lineTo(32, -12); g.lineTo(24, -10); g.fill(); g.fillStyle = '#5d2f16'; g.beginPath(); g.moveTo(-20, 0); g.lineTo(-32, -18); g.lineTo(-10, -10); g.fill(); },
    bus: () => { g.fillStyle = '#d8342a'; round(-30, -18, 60, 32, 4); g.fill(); g.fillStyle = '#cfe8f4'; for (let i = 0; i < 4; i++) g.fillRect(-26 + i * 14, -12, 11, 11); g.fillStyle = '#17181a'; for (const x of [-17, 17]) { g.beginPath(); g.arc(x, 15, 7, 0, 7); g.fill(); } },
  };
  function round(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---------------------------------------------------------------- signboards
  const boards = {};
  BOARDS.forEach(([trade, name, small, style, icon], i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 128, st = STYLE[style];
    cell(x, y, 512, 128, (w, h) => {
      const gr = style === 'print' || style === 'rickshaw' ? g.createLinearGradient(0, 0, w, h * 0.6) : g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, st.bg[0]); gr.addColorStop(1, st.bg[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (style === 'print') { g.globalAlpha = 0.16; g.fillStyle = '#fff'; for (let a = 0; a < 18; a++) { g.beginPath(); g.moveTo(w * 0.15, h); g.lineTo(w * 0.15 + Math.cos(a * 0.35) * 700, h + Math.sin(a * 0.35) * 700); g.lineTo(w * 0.15 + Math.cos(a * 0.35 + 0.14) * 700, h + Math.sin(a * 0.35 + 0.14) * 700); g.fill(); } g.globalAlpha = 1; }
      if (style === 'rickshaw') for (let a = 0; a < 9; a++) { flower(30 + R() * (w - 60), pick([16, h - 16]), 9 + R() * 5, pick(['#fff', '#ffe14a', '#3bb0d8', '#d92a55'])); }
      // Borders: plain, double or painted scallops.
      g.strokeStyle = st.border; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
      if (i % 3 === 0) { g.lineWidth = 1.5; g.strokeRect(12, 12, w - 24, h - 24); }
      if (i % 3 === 1) for (let a = 0; a < 26; a++) { g.fillStyle = st.border; g.beginPath(); g.arc(16 + a * 19.2, 9, 5, 0, Math.PI); g.fill(); g.beginPath(); g.arc(16 + a * 19.2, h - 9, 5, Math.PI, 0); g.fill(); }
      if (i % 4 === 2) for (const cx of [20, w - 20]) for (const cy of [20, h - 20]) { g.fillStyle = st.small; g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 9, cy); g.lineTo(cx, cy + 9); g.lineTo(cx - 9, cy); g.fill(); }
      const both = icon && name.length < 13, tx = icon ? (both ? w / 2 : w / 2 + 34) : w / 2, tw = icon ? (both ? w - 172 : w - 118) : w - 60;
      if (icon) for (const [ix, ok] of [[54, true], [w - 54, both]]) if (ok) { g.save(); g.translate(ix, h / 2); g.fillStyle = style === 'white' || style === 'paintedwhite' || style === 'pump' ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(0, 0, 39, 0, 7); g.fill(); ICON[icon](icon === 'cross' ? (style === 'green' ? '#ffffff' : '#c7241d') : 0); g.restore(); }
      const serif = i % 3 === 2;
      g.save(); g.translate(tx, h * 0.41); if (i % 5 === 3) g.transform(1, 0, -0.12, 1, 0, 0);
      text(name, 0, 0, 62, tw, { font: serif ? SERIF : SANS, weight: 800, fill: st.fg, stroke: st.edge, lw: 7, shadow: style === 'white' || style === 'paintedwhite' || style === 'mosque' ? null : st.edge }); g.restore();
      text(small, tx, h * 0.795, 24, tw, { weight: 600, fill: st.small });
      wear(w, h, style === 'mosque' || style === 'print' ? 0.5 : 1);
    });
    (boards[trade] ||= []).push({ uv: uv(x, y, 512, 128), edge: rgb(st.bg[1]), trade });
  });
  function flower(x, y, r, c) { g.fillStyle = c; for (let p = 0; p < 6; p++) { g.beginPath(); g.ellipse(x + Math.cos(p * 1.047) * r * 0.6, y + Math.sin(p * 1.047) * r * 0.6, r * 0.5, r * 0.34, p * 1.047, 0, 7); g.fill(); } g.fillStyle = '#f2b01e'; g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill(); }

  // ---------------------------------------------------------------- posters, sack prints, painted panels
  const Y2 = 1408, posters = [];
  POSTERS.forEach(([a, b, c, bg, fg], i) => {
    const x = i * 128;
    cell(x, Y2, 128, 256, (w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg); gr.addColorStop(1, '#1a1a1a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = fg; g.globalAlpha = 0.9; g.beginPath(); g.arc(w / 2, 158, 38, 0, 7); g.fill(); g.globalAlpha = 1;
      g.save(); g.translate(w / 2, 158);
      if (i === 0) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); g.fillStyle = '#17181a'; for (let p = 0; p < 6; p++) { g.beginPath(); g.arc(Math.cos(p * 1.257) * (p ? 17 : 0), Math.sin(p * 1.257) * (p ? 17 : 0), p ? 5 : 7, 0, 7); g.fill(); } }
      else { g.scale(1.1, 1.1); ICON[['', 'bowl', 'book', 'camera', 'cross', 'leaf', 'cup', 'phone'][i]]?.('#c7241d'); }
      g.restore();
      text(a, w / 2, 34, 30, w - 14, { fill: fg, weight: 800, stroke: 'rgba(0,0,0,.4)', lw: 3 }); text(b, w / 2, 74, 34, w - 12, { fill: '#fff', weight: 800, stroke: 'rgba(0,0,0,.4)', lw: 3 }); text(c, w / 2, 226, 18, w - 14, { fill: fg, weight: 600 });
      wear(w, h, 0.8);
      g.fillStyle = '#c9c2ae'; for (let t = 0; t < 5; t++) { const px = pick([0, w]), py = R() * h; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (R() - 0.5) * 60, py + 10 + R() * 20); g.lineTo(px, py + 34); g.fill(); } // torn edges
    });
    posters.push(uv(x, Y2, 128, 256));
  });
  const sacks = [];
  const sackPrint = (x, a, b, col, col2) => { cell(x, Y2, 256, 256, (w, h) => { g.fillStyle = '#efece2'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(16, 70, w - 32, 74); g.fillStyle = col2; g.fillRect(16, 150, w - 32, 9); g.fillRect(16, 54, w - 32, 9); text(a, w / 2, 108, 60, w - 50, { fill: '#fff', weight: 800 }); text(b, w / 2, 188, 30, w - 60, { fill: col, weight: 700 }); g.globalAlpha = 0.05; g.fillStyle = '#4a3a20'; for (let i = 0; i < 64; i++) { g.fillRect(0, i * 4, w, 1.5); g.fillRect(i * 4, 0, 1.5, h); } g.globalAlpha = 1; wear(w, h, 1); }); sacks.push(uv(x, Y2, 256, 256)); };
  sackPrint(1024, 'সোনালী চাউল', 'ওজন ৫০ কেজি', '#c0342b', '#2f7a45'); sackPrint(1280, 'মাঠবন্ধু সার', 'নেট ওজন ৫০ কেজি', '#1f5fa8', '#d8a11c');
  const panels = [];
  const panel = (x, bg, scene) => { cell(x, Y2, 256, 256, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); scene(w, h); g.strokeStyle = '#f4d23a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.strokeStyle = '#d02a5a'; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h - 28); for (const [a, b] of [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]]) flower(a, b, 18, '#ffffff'); wear(w, h, 0.7); }); panels.push(uv(x, Y2, 256, 256)); };
  // Rickshaw-art panels: a river at sunset with boats, and a pair of birds with flowers.
  panel(1536, '#3aa6d0', (w, h) => { const s = g.createLinearGradient(0, 0, 0, h * 0.6); s.addColorStop(0, '#f2803a'); s.addColorStop(1, '#ffe08a'); g.fillStyle = s; g.fillRect(0, 0, w, h * 0.56); g.fillStyle = '#e63b2a'; g.beginPath(); g.arc(w * 0.62, h * 0.4, 24, 0, 7); g.fill(); g.fillStyle = '#1f7f4a'; g.beginPath(); g.moveTo(0, h * 0.56); for (let i = 0; i <= 16; i++) g.lineTo((i / 16) * w, h * (0.5 - 0.09 * Math.abs(Math.sin(i * 1.3)))); g.lineTo(w, h * 0.57); g.fill(); g.fillStyle = '#2a6fb5'; g.fillRect(0, h * 0.56, w, h * 0.44); for (const [bx, by, q] of [[80, 172, 1], [170, 200, 1.3]]) { g.save(); g.translate(bx, by); g.scale(q, q); g.fillStyle = '#5b2c14'; g.beginPath(); g.moveTo(-34, -6); g.quadraticCurveTo(0, 16, 34, -8); g.lineTo(24, 6); g.lineTo(-24, 6); g.fill(); g.fillStyle = '#f7f0d8'; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -46); g.quadraticCurveTo(28, -26, 4, -6); g.fill(); g.restore(); } g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = 160 + i * 9; g.beginPath(); g.moveTo(R() * 150, y); g.lineTo(R() * 90 + 150, y); g.stroke(); } });
  panel(1792, '#c71f58', (w, h) => { for (let i = 0; i < 9; i++) flower(40 + R() * 176, 40 + R() * 176, 14 + R() * 12, pick(['#ffe14a', '#ffffff', '#38c0b0', '#ff9a3c'])); for (const sx of [1, -1]) { g.save(); g.translate(w / 2 + sx * 42, h * 0.55); g.scale(sx, 1); g.fillStyle = '#1f6fd0'; g.beginPath(); g.ellipse(0, 0, 26, 17, -0.3, 0, 7); g.fill(); g.beginPath(); g.arc(-22, -20, 11, 0, 7); g.fill(); g.fillStyle = '#ffb21e'; g.beginPath(); g.moveTo(-31, -22); g.lineTo(-42, -17); g.lineTo(-30, -15); g.fill(); g.fillStyle = '#25b06a'; for (let f = 0; f < 5; f++) { g.save(); g.translate(20, 4); g.rotate(-0.2 + f * 0.24); g.beginPath(); g.ellipse(30, 0, 32, 7, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(-24, -22, 3, 0, 7); g.fill(); g.restore(); } });

  // ---------------------------------------------------------------- strips of goods: 512 x 64, n items across
  const Y3 = 1664, strips = {};
  const strip = (id, n, fn) => { const i = Object.keys(strips).length, x = (i % 4) * 512, y = Y3 + Math.floor(i / 4) * 64, w = 512 / n; for (let k2 = 0; k2 < n; k2++) cell(x + k2 * w, y, w, 64, (a, b) => fn(a, b, k2)); strips[id] = { n, uv: (j) => uv(x + (j % n) * w, y, w, 64, 0.8), all: uv(x, y, 512, 64) }; };
  const bright = ['#d62828', '#f2b705', '#1d8a4e', '#1f5fb8', '#e8641b', '#7b2d8b', '#e9e4d4', '#0f8a94', '#d4477c', '#5a3218'];
  const box = (w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,.28)'); s.addColorStop(0.12, 'rgba(255,255,255,.16)'); s.addColorStop(0.85, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = s; g.fillRect(0, 0, w, h); };
  const label = (w, h, y0, y1, c, t) => { g.fillStyle = c; g.fillRect(2, y0, w - 4, y1 - y0); if (t) text(t, w / 2, (y0 + y1) / 2, 13, w - 5, { fill: c === '#ffffff' || c === '#fff29a' || c === '#e9e4d4' ? '#b3211c' : '#fff', weight: 800 }); };
  const words = ['চা', 'গুঁড়া', 'বিস্কুট', 'সাবান', 'মসলা', 'নুডুলস', 'চিপস', 'লবণ', 'চানাচুর', 'মরিচ', 'হলুদ', 'দুধ', 'কেক', 'টোস্ট', 'চিনি', 'সেমাই'];
  strip('packets', 16, (w, h, i) => { box(w, h, bright[i % 10]); label(w, h, 18, 36, i % 2 ? '#ffffff' : '#fff29a', words[i]); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(w / 2, 49, 7, 0, 7); g.fill(); g.fillStyle = bright[(i + 3) % 10]; g.beginPath(); g.arc(w / 2, 49, 4.6, 0, 7); g.fill(); });
  strip('boxes', 16, (w, h, i) => { box(w, h, bright[(i * 3 + 1) % 10]); label(w, h, 8, 26, bright[(i + 5) % 10], words[(i * 5 + 3) % 16]); g.fillStyle = 'rgba(255,255,255,.35)'; for (let k2 = 0; k2 < 4; k2++) g.fillRect(4, 34 + k2 * 6, w - 8 - R() * 8, 2); });
  strip('bottles', 16, (w, h, i) => { g.fillStyle = '#1b1612'; g.fillRect(0, 0, w, h); const c = ['#7a3a10', '#c9a227', '#2c6e3a', '#e6e0c4', '#b3211c', '#3a2414'][i % 6]; g.fillStyle = c; round(5, 16, w - 10, 47, 5); g.fill(); g.fillRect(w / 2 - 4, 5, 8, 14); g.fillStyle = bright[(i * 7) % 10]; g.fillRect(w / 2 - 5, 1, 10, 7); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(8, 18, 3, 42); label(w, h, 34, 48, bright[(i * 3 + 2) % 10], words[(i * 3) % 16]); });
  strip('jars', 8, (w, h, i) => { g.fillStyle = '#2a211a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(206,222,222,.85)'; round(5, 12, w - 10, 50, 7); g.fill(); const c = ['#c98a45', '#e3b04b', '#8c4a22', '#d9c08a', '#b5532a', '#f0d9a0', '#7a5230', '#cc6f3c'][i]; for (let k2 = 0; k2 < 40; k2++) { g.fillStyle = c; g.globalAlpha = 0.6 + R() * 0.4; g.beginPath(); g.ellipse(10 + R() * (w - 20), 24 + R() * 34, 6, 3.4, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = pick(['#c7241d', '#1f5fb8', '#1d8a4e', '#e9b11c']); round(8, 3, w - 16, 12, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(10, 16, 4, 42); });
  strip('pills', 16, (w, h, i) => { box(w, h, ['#f2f2ee', '#e8f0f4', '#f4efe2', '#dfeee4'][i % 4]); const c = ['#1f6fb8', '#1d8a4e', '#c7241d', '#e8641b', '#0f8a94', '#7b2d8b'][i % 6]; g.fillStyle = c; g.fillRect(0, 6 + (i % 3) * 14, w, 12); g.fillStyle = 'rgba(60,60,60,.45)'; for (let k2 = 0; k2 < 3; k2++) g.fillRect(4, 46 + k2 * 5, w - 10 - R() * 8, 2); });
  strip('pills2', 32, (w, h, i) => { box(w, h, ['#ffffff', '#cfe2f0', '#f6d9d4', '#d8ecd2', '#efe3b8'][i % 5]); g.fillStyle = bright[(i * 7 + 3) % 10]; g.fillRect(2, 12, w - 4, 16); g.fillRect(2, 48, w - 4, 4); });
  strip('folded', 8, (w, h, i) => { const n = 7; for (let k2 = 0; k2 < n; k2++) { const y = (k2 / n) * h, c = ['#b3214a', '#e39a1c', '#1c7f86', '#5a2c86', '#2f8a4a', '#d4567a', '#1d4a94', '#e8dcc0', '#8a1c1c', '#c9b23a'][(k2 * 3 + i * 5) % 10]; const s = g.createLinearGradient(0, y, 0, y + h / n); s.addColorStop(0, c); s.addColorStop(0.65, c); s.addColorStop(1, '#120c08'); g.fillStyle = s; g.fillRect(0, y, w, h / n); if ((k2 + i) % 2) { g.fillStyle = 'rgba(255,226,140,.75)'; g.fillRect(0, y + 2, w, 1.4); } } });
  strip('saree', 8, (w, h, i) => { const a = ['#c2184b', '#0f7a6a', '#4a1f86', '#d9731a', '#1c4fa0', '#8a1620', '#e0b92a', '#2f7a2f'][i], b = ['#f4c542', '#ffdf8a', '#e8a0c8', '#fff0c0', '#f2c14a', '#e9d08a', '#a4170f', '#ffe14a'][i]; g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 11, w, 11); g.fillStyle = a; for (let k2 = 0; k2 < 8; k2++) { g.beginPath(); g.arc(4 + k2 * 8, h - 5.5, 2.6, 0, 7); g.fill(); } g.fillStyle = b; for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) { g.beginPath(); g.arc(6 + x * 13 + (y % 2) * 6, 13 + y * 11, 1.7, 0, 7); g.fill(); } });
  strip('check', 8, (w, h, i) => { const a = ['#b3211c', '#1d7a46', '#1d4a94', '#8a1c50', '#d8891a', '#5a3218', '#0f7a86', '#c2325a'][i], b = ['#f3e6c4', '#f1d04a', '#d6e4ee', '#f2b8c8', '#7a1712', '#e8c98a', '#ffe28a', '#fff'][i]; g.fillStyle = a; g.fillRect(0, 0, w, h); g.globalAlpha = 0.55; g.fillStyle = b; for (let k2 = 0; k2 < 4; k2++) { g.fillRect(k2 * 16 + 2, 0, 5, h); g.fillRect(0, k2 * 16 + 2, w, 5); g.fillRect(k2 * 16 + 11, 0, 1.4, h); g.fillRect(0, k2 * 16 + 11, w, 1.4); } g.globalAlpha = 1; });
  strip('books', 16, (w, h, i) => { for (let k2 = 0; k2 < 4; k2++) { const x = k2 * w / 4, c = bright[(i * 4 + k2 * 3) % 10]; g.fillStyle = c; g.fillRect(x, 4 + R() * 8, w / 4, h); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + w / 4 - 1, 0, 1, h); g.fillStyle = 'rgba(255,240,200,.8)'; g.fillRect(x + 1.5, 20, w / 4 - 4, 14); } });
  strip('gadgets', 16, (w, h, i) => { box(w, h, ['#f0f0f0', '#d92a2a', '#1f5fb8', '#f2b705'][i % 4]); g.fillStyle = '#fff'; g.fillRect(3, 12, w - 6, 40); g.strokeStyle = g.fillStyle = ['#17181a', '#3a3f45', '#c7241d', '#2c6e3a'][(i * 3) % 4]; g.lineWidth = 2.4; if (i % 3 === 0) round(9, 16, w - 18, 32, 3), g.fill(); else if (i % 3 === 1) { g.beginPath(); for (let k2 = 0; k2 < 40; k2++) g.lineTo(w / 2 + Math.cos(k2 * 0.5) * (3 + k2 * 0.18), 32 + Math.sin(k2 * 0.5) * (3 + k2 * 0.3)); g.stroke(); } else { g.beginPath(); g.arc(w / 2, 26, 7, 3.14, 0); g.stroke(); g.fillRect(w / 2 - 9, 26, 5, 14); g.fillRect(w / 2 + 4, 26, 5, 14); } });
  strip('cans', 8, (w, h, i) => { g.fillStyle = '#15110e'; g.fillRect(0, 0, w, h); const s = g.createLinearGradient(3, 0, w - 3, 0); s.addColorStop(0, '#5a5a58'); s.addColorStop(0.3, '#e8e8e2'); s.addColorStop(1, '#6a6a66'); g.fillStyle = s; g.fillRect(3, 8, w - 6, 56); g.fillStyle = bright[(i * 3) % 10]; g.fillRect(3, 20, w - 6, 32); text(['রং', 'বার্নিশ', 'গ্রিজ', 'আঠা', 'তারপিন', 'পুডিং', 'ডিসটেম্পার', 'প্রাইমার'][i], w / 2, 36, 18, w - 14, { weight: 800, fill: '#fff' }); });
  strip('sachets', 16, (w, h, i) => { const c = bright[(i * 7 + 1) % 10]; for (let k2 = 0; k2 < 4; k2++) { g.fillStyle = c; g.fillRect(1, k2 * 16 + 0.5, w - 2, 15); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(4, k2 * 16 + 4, w - 8, 4.5); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(1, k2 * 16 + 0.5, w - 2, 1.4); g.fillStyle = bright[(i + 4) % 10]; g.fillRect(5, k2 * 16 + 10, w - 14, 2.6); } });
  strip('shoes', 8, (w, h, i) => { g.fillStyle = '#d8cfba'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, h - 8, w, 8); for (const y of [30, 54]) { g.save(); g.translate(w / 2 + (y > 40 ? 3 : -3), y - 4); g.scale(0.94, 0.74); g.fillStyle = ['#3a2414', '#17181a', '#8a5a2c', '#c7241d', '#f0f0ea', '#1f3f78', '#5a3a22', '#d4477c'][i]; g.beginPath(); g.moveTo(-28, 12); g.lineTo(-26, -10); g.lineTo(-8, -12); g.quadraticCurveTo(6, 0, 25, 2); g.quadraticCurveTo(30, 7, 28, 13); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-28, 12, 57, 3); g.restore(); } });
  strip('photos', 8, (w, h, i) => { g.fillStyle = '#7a4a20'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b26a'; g.fillRect(3, 3, w - 6, h - 6); const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, ['#9cc8e0', '#e8b0b8', '#b8d8a8', '#d8c8a0'][i % 4]); s.addColorStop(1, '#6a7a86'); g.fillStyle = s; g.fillRect(7, 7, w - 14, h - 14); g.fillStyle = '#8a5a3a'; g.beginPath(); g.arc(w / 2, 27, 8.5, 0, 7); g.fill(); g.fillStyle = '#17120e'; g.beginPath(); g.arc(w / 2, 23.5, 8.8, 3.1, 0.05); g.fill(); g.fillStyle = bright[i]; g.beginPath(); g.ellipse(w / 2, 57, 17, 20, 0, 3.14, 0); g.fill(); });
  // Trays seen from above: rosogolla, laddu, jilapi, chomchom, sondesh, kalojam, barfi, doi.
  strip('sweets', 8, (w, h, i) => {
    const s = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 42); s.addColorStop(0, '#dcdcd6'); s.addColorStop(1, '#8f8f8a'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    const bit = (x, y, rx, ry, c, a = 0) => { g.fillStyle = 'rgba(30,16,6,.45)'; g.beginPath(); g.ellipse(x + 1.3, y + 1.8, rx, ry, a, 0, 7); g.fill(); const q = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 0.5, x, y, rx * 1.15); q.addColorStop(0, '#fff6e2'); q.addColorStop(0.28, c); q.addColorStop(1, c); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
    if (i === 2) { g.lineCap = 'round'; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) for (const [c, lw] of [['#7a2f06', 5], ['#ee8a14', 3.6]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let a = 0; a < 16; a += 0.5) g.lineTo(11 + x * 21 + Math.cos(a) * (1 + a * 0.5), 11 + y * 21 + Math.sin(a) * (1 + a * 0.5)); g.stroke(); } return; }
    if (i === 7) { g.fillStyle = '#8a4a26'; g.beginPath(); g.arc(w / 2, h / 2, 30, 0, 7); g.fill(); g.fillStyle = '#f2dfb8'; g.beginPath(); g.arc(w / 2, h / 2, 25, 0, 7); g.fill(); g.fillStyle = 'rgba(180,120,60,.35)'; g.beginPath(); g.arc(w / 2 - 5, h / 2 + 4, 16, 0, 7); g.fill(); return; }
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const X = 7 + x * 12.5 + (y % 2) * 3, Y = 7 + y * 12.5; if (i === 0) bit(X, Y, 6, 6, '#f1ece0'); else if (i === 1) bit(X, Y, 6, 6, '#e08a1a'); else if (i === 3) bit(X, Y, 7, 4.4, '#c88a5a', 0.2); else if (i === 5) bit(X, Y, 6, 5.5, '#3f1c10'); else { g.fillStyle = 'rgba(30,16,6,.4)'; g.fillRect(X - 4.4, Y - 4, 11, 11); g.fillStyle = i === 4 ? '#efe0be' : pick(['#f2d8c0', '#cfe0b0', '#f0c8c8']); g.fillRect(X - 5.4, Y - 5.4, 10.8, 10.8); } }
  });
  strip('calendar', 8, (w, h, i) => { g.fillStyle = '#f2eee2'; g.fillRect(0, 0, w, h); const s = g.createLinearGradient(0, 0, 0, 34); s.addColorStop(0, ['#7ab8e0', '#f0a860', '#a0d0b8', '#c8a0d0'][i % 4]); s.addColorStop(1, '#2f7a3a'); g.fillStyle = s; g.fillRect(3, 3, w - 6, 32); flower(w / 2, 20, 11, pick(bright)); g.fillStyle = '#b3211c'; for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { g.fillStyle = x === 5 ? '#c7241d' : '#444'; g.fillRect(6 + x * 7.6, 39 + y * 4.6, 3.6, 2.4); } });
  strip('news', 8, (w, h, i) => { g.fillStyle = ['#e6e0cf', '#dcd8cc', '#ece6d4', '#d8d0bc'][i % 4]; g.fillRect(0, 0, w, h); text('সোনাপুর বার্তা', w / 2, 9, 13, w - 6, { fill: '#17181a', weight: 800 }); g.fillStyle = 'rgba(40,40,40,.55)'; for (let y = 0; y < 14; y++) for (let x = 0; x < 3; x++) if (!(x === 1 && y > 2 && y < 9)) g.fillRect(3 + x * 20, 18 + y * 3.2, 17 - R() * 5, 1.3); g.fillStyle = '#8a8478'; g.fillRect(23, 26, 18, 20); });
  strip('bangles', 16, (w, h, i) => { g.fillStyle = '#2a1016'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) { g.fillStyle = ['#e23c6a', '#f1c92b', '#2aa968', '#3a7fe0', '#e8e8f0', '#c050c8'][(i + (y >> 2)) % 6]; g.fillRect(3, y * 4 + 0.6, w - 6, 2.6); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(7, y * 4 + 1, 3, 1); } });
  strip('floral', 4, (w, h, i) => { g.fillStyle = ['#0f6b45', '#1c4fa0', '#b3214a', '#e9dfc4'][i]; g.fillRect(0, 0, w, h); for (let x = 0; x < 4; x++) flower(16 + x * 32, 32, 15, ['#f4e6b8', '#ffffff', '#ffd34a', '#c7241d'][i]); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 2, w, 3); g.fillRect(0, h - 5, w, 3); });
  strip('prices', 4, (w, h, i) => { g.fillStyle = i % 2 ? '#1a2a22' : '#17181a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a6a3a'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); const rows = [['ভাত', '২০'], ['মাছ', '৮০'], ['ডাল', '১৫'], ['চা', '১০'], ['ডিজেল', '১০৫'], ['অকটেন', '১২৫'], ['পেট্রোল', '১২১'], ['আলু', '৩০'], ['পেঁয়াজ', '৬০'], ['বেগুন', '৪০'], ['বগুড়া', '৮টা'], ['ঢাকা', '১০টা']]; for (let r = 0; r < 3; r++) { const [a, b] = rows[(i * 3 + r) % 12]; text(a, 12, 16 + r * 17, 17, 66, { align: 'left', fill: '#f4efdc', weight: 600 }); text(b, w - 12, 16 + r * 17, 17, 42, { align: 'right', fill: '#ffd94a', weight: 700 }); } });

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.max(4, ctx.q.aniso); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  ctx.baker.bytes += S * S * k * k * 5.33;
  return { texture: t, canvas: cv, boards, posters, sacks, panels, strips };
}
