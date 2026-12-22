// Everything the game rules read but never change: places, passengers and what
// they say, races, feats, upgrades and paints.

/** Stops that are not on the map's own list of places. s is metres along the road. */
export const EXTRA_PLACES = [
  { id: 'school', en: 'Bandhpara School', bn: 'বাঁধপাড়া স্কুল', road: 'bandh1', s: 330 },
  { id: 'haat', en: 'Haat gate', bn: 'হাটের গেট', road: 'bazarSt', s: 116 },
  { id: 'pump', en: 'Fuel pump', bn: 'তেলের পাম্প', road: 'hwyMid', s: 330 },
  { id: 'cinema', en: 'Chitrabani Cinema', bn: 'চিত্রবাণী সিনেমা', road: 'z23', s: 60 },
  { id: 'railgate', en: 'Rail gate', bn: 'রেল গেট', road: 'hwyWest', s: -205 },
  { id: 'kalibari', en: 'Shantinagar', bn: 'শান্তিনগর', road: 'village2', s: 300 },
  { id: 'notunpara', en: 'Notunpara', bn: 'নতুনপাড়া', road: 'south3', s: 250 },
  { id: 'setupara', en: 'Setupara', bn: 'সেতুপাড়া', road: 'village1', s: 50 },
  { id: 'beltoli', en: 'Beltoli', bn: 'বেলতলী', road: 'cityS', s: 900 },
  { id: 'mohasorok', en: 'Highway tea stall', bn: 'মহাসড়কের চা', road: 'hwyWest', s: 760 },
  { id: 'eastmor', en: 'Purbo Mor', bn: 'পূর্ব মোড়', road: 'hwyEast', s: 200 },
  { id: 'dhankhet', en: 'Paddy research farm', bn: 'ধান গবেষণা খামার', road: 'west1', s: 560 },
];

/** Settlements announced by a banner when you drive in. r = radius in metres. */
export const SETTLEMENTS = [
  { id: 'city', en: 'Sonapur Town', bn: 'সোনাপুর শহর', x: 1100, z: -900, r: 300, box: true },
  { id: 'bazar', en: 'Sonapur Bazar', bn: 'সোনাপুর বাজার', x: -440, z: -640, r: 190, box: true },
  { id: 'bashbagan', en: 'Bashbagan', bn: 'বাঁশবাগান', x: 800, z: 300, r: 165 },
  { id: 'shantinagar', en: 'Shantinagar', bn: 'শান্তিনগর', x: 1025, z: 560, r: 150 },
  { id: 'dakshinpara', en: 'Dakshinpara', bn: 'দক্ষিণপাড়া', x: 640, z: 985, r: 135 },
  { id: 'ghat', en: 'Kheya Ghat', bn: 'খেয়া ঘাট', x: -270, z: 965, r: 145 },
  { id: 'notunpara', en: 'Notunpara', bn: 'নতুনপাড়া', x: -590, z: 910, r: 90 },
  { id: 'poshchimpara', en: 'Poshchimpara', bn: 'পশ্চিমপাড়া', x: -1170, z: 80, r: 165 },
  { id: 'kiln', en: 'Sonapur Brickfield', bn: 'সোনাপুর ইটভাটা', x: -1060, z: 640, r: 125 },
  { id: 'uttarpara', en: 'Uttarpara', bn: 'উত্তরপাড়া', x: 180, z: -1480, r: 165 },
  { id: 'purbopara', en: 'Purbopara', bn: 'পূর্বপাড়া', x: 1520, z: 180, r: 140 },
  { id: 'setupara', en: 'Setupara', bn: 'সেতুপাড়া', x: 545, z: 85, r: 80 },
  { id: 'bandhpara', en: 'Bandhpara', bn: 'বাঁধপাড়া', x: -150, z: 15, r: 105 },
  { id: 'setu', en: 'Lal Setu', bn: 'লাল সেতু', x: 305, z: 62, r: 48 },
];

export const RAMP_NAMES = [
  ['Notunpara plank', 'নতুনপাড়া তক্তা'], ['Kiln plank', 'ভাটার তক্তা'], ['Dakshinpara plank', 'দক্ষিণপাড়া তক্তা'], ['Highway plank, east', 'মহাসড়ক তক্তা, পূর্ব'],
  ['Highway plank, west', 'মহাসড়ক তক্তা, পশ্চিম'], ['River leap, eastbound', 'নদী পার, পূর্বমুখী'], ['River leap, westbound', 'নদী পার, পশ্চিমমুখী'],
];

// ------------------------------------------------------------------ passengers
export const NAMES = {
  male: [['Rahim chacha', 'রহিম চাচা'], ['Karim mia', 'করিম মিয়া'], ['Jashim', 'জসিম'], ['Hasan', 'হাসান'], ['Mofiz sir', 'মফিজ স্যার'], ['Belal', 'বেলাল'], ['Nayeem', 'নাঈম'], ['Tota mia', 'তোতা মিয়া'], ['Shafiq', 'শফিক'], ['Dulal', 'দুলাল'], ['Anwar', 'আনোয়ার'], ['Motin bhai', 'মতিন ভাই']],
  female: [['Rahima khala', 'রহিমা খালা'], ['Salma apa', 'সালমা আপা'], ['Nasrin', 'নাসরিন'], ['Moyna', 'ময়না'], ['Jorina bua', 'জরিনা বুয়া'], ['Shirin', 'শিরিন'], ['Parul', 'পারুল'], ['Kohinoor apa', 'কোহিনূর আপা'], ['Bilkis', 'বিলকিস'], ['Rupa', 'রুপা'], ['Tahmina', 'তাহমিনা'], ['Laily', 'লাইলী']],
};

/** Temperaments change what earns a tip. thrill: likes stunts, calm: hates bumps, hurry: pays for speed. */
export const TEMPER = {
  thrill: { tip: 1.5, crash: 0.6, speed: 0.9, note: 'Loves a wild ride' },
  calm: { tip: 0.6, crash: 1.5, speed: 1, note: 'Carrying eggs' },
  hurry: { tip: 0.9, crash: 1, speed: 1.6, note: 'Late already' },
  easy: { tip: 1, crash: 0.9, speed: 1, note: 'In a good mood' },
};

export const LINES = {
  hello: ['Bhai, jaben? Cholen cholen!', 'Assalamu alaikum bhai. Ektu joldi, please.', 'Ei rickshaw! Koto neben?', 'Bhai, meter nai? Accha, cholen.'],
  helloThrill: ['Bhai, shunechi apni pagla driver. Dekhi to!', 'Full speed, bhai. Full!'],
  helloCalm: ['Bhai, aste jaben. Bag-e dim ache, dui dozen.', 'Aste bhai, ami ekhono nasta korini.'],
  helloHurry: ['Joldi bhai, joldi! Bus chhere dibe!', 'Exam das-tay. Ekhon das-ta!'],
  fast: ['Ore baba! Eta rickshaw na rocket?', 'Bhai, chosma ure gelo!', 'Amar chul thik ache?', 'Bhai, aste! Amar cha pore gelo!'],
  drift: ['Eh! Eh! Ghurche keno?', 'Bhai, soja rasta ache to!', 'Abar koren! Abar!', 'Amar pet-ta ekhono ager more.'],
  air: ['Amra urchi, bhai! Urchi!', 'Ammaaa!', 'Chaka koi? Chaka koi?', 'Pakhi dekhlam. Kache theke.'],
  near: ['Oi! Ek inch! Ek inch chilo!', 'Bus-tar rong lege geche mone hoy.', 'Chokh bondho korechilam. Bachlam?', 'Bhai, amar dui bachcha ache!'],
  smash: ['Ei! Oi aam-gula ke debe?', 'Dokan-ta ekhane chilo, tai na?', 'Bhai, bajar korte hobe na ar.', 'Keu dekheni. Cholen cholen!'],
  crash: ['Ah! Amar komor!', 'Bhai, chokh khule chalan!', 'Bhara kom dibo, bole rakhlam.', 'Dim shesh. Shob dim shesh.'],
  slow: ['Bhai, ghumaye gelen?', 'Hete gele age jaitam.', 'Ei je, chagol-tao overtake korlo.'],
  late: ['Bhai, time nai! Time nai!', 'Joldi! Joldi! Joldi!', 'Ar beshi nai, ektu tanen!'],
  happy: ['Darun! Rakhen bhai, bakshish.', 'Eto joldi? Ami to ready-i na!', 'Kalke abar ashben, thik ache?', 'Ek number driver, bhai!'],
  fine: ['Thik ache bhai, dhonnobad.', 'Bhalo thaken bhai.', 'Pouchhe gechi. Beche achi.'],
  angry: ['Thaman! Ami hete jabo!', 'Bus chole geche. Bhara-o chole geche.', 'Ar kokhono na, bhai. Kokhono na.'],
  wreck: ['Rickshaw nai, bhara-o nai.', 'Ami bolechilam na? Bolechilam!'],
};

// ------------------------------------------------------------------ races
// way: waypoints. ['road', f] with f = 0..1 along it, or { x, z, hw, gate } for open ground.
export const RACES = [
  {
    id: 'bandh', en: 'Bandh Sprint', bn: 'বাঁধ স্প্রিন্ট', note: 'Along the embankment, over the red bridge, into the bamboo.', kind: 'Sprint', open: true,
    way: [['bandh1', 0.03], ['bandh2', 0.5], ['village1', 1]], rivals: 5, skill: 0.75, top: 46, prize: [700, 400, 250], color: '#0f6a45',
  },
  {
    id: 'bazar', en: 'Bazar Dash', bn: 'বাজার ড্যাশ', note: 'Straight through the bazar on market day. Mind the oranges.', kind: 'Sprint', open: true,
    way: [['hwyMid', 0.36], ['bazarSt', 0.5], ['bandh1', 0.8]], rivals: 4, skill: 0.77, top: 42, prize: [700, 400, 250], color: '#c3271b',
  },
  {
    id: 'shohor', en: 'Shohor Circuit', bn: 'শহর সার্কিট', note: 'Two laps of the town. Eight tight corners each time round.', kind: '2 laps', open: true, loop: true, laps: 2,
    way: [['x01', 0.5], ['x11', 0.5], ['x21', 0.5], ['z31', 0.5], ['x32', 0.5], ['z42', 0.5], ['x33', 0.5], ['x23', 0.5], ['x13', 0.5], ['z12', 0.5], ['x02', 0.5], ['z01', 0.5]], rivals: 5, skill: 0.81, top: 40, prize: [900, 500, 300], color: '#1c6f8c',
  },
  {
    id: 'gram', en: 'Gram Rally', bn: 'গ্রাম র‍্যালি', note: 'A long loop on dirt: brickfield, Notunpara, and home along the dyke.', kind: 'Rally', loop: true, laps: 1,
    way: [['west2', 0.12], ['west3', 0.5], ['link', 0.5], ['bandh1', 0.5], ['west1', 0.5]], rivals: 5, skill: 0.84, top: 44, prize: [1200, 700, 400], color: '#a8632a',
  },
  {
    id: 'highway', en: 'Highway Blast', bn: 'হাইওয়ে ব্লাস্ট', note: 'Edge of the map to the edge of town, flat out.', kind: 'Top speed',
    way: [['hwyWest', 0.02], ['hwyMid', 0.5], ['hwyMid', 0.95]], rivals: 5, skill: 0.88, top: 72, prize: [1500, 900, 500], color: '#d98a12',
  },
  {
    id: 'leap', en: 'River Leap', bn: 'নদী পার', note: 'Two ramps, one river, twice across. Against the clock.', kind: 'Stunt', stunt: true,
    // Measured from the two big ramps: east over the first, round in the field, back west over the second.
    way: (L) => {
      const a = L.ramps[5], b = L.ramps[6], g = (x, z, hw = 6) => ({ x, z, hw, gate: true }), p = (x, z) => ({ x, z, hw: 6 });
      return [p(a.x - 400, a.z), p(a.x - 200, a.z), g(a.x - 60, a.z, 5), p(a.x, a.z), g(a.x + 190, a.z, 9), p(a.x + 250, a.z - 12), g(a.x + 310, a.z - 34, 7), p(a.x + 348, a.z - 28), g(a.x + 364, a.z, 7), p(a.x + 346, a.z + 22), g(a.x + 300, b.z, 6), p(b.x + 140, b.z), g(b.x + 62, b.z, 5), p(b.x, b.z), g(b.x - 180, b.z, 9), p(b.x - 260, b.z), p(b.x - 420, b.z)];
    },
    rivals: 0, skill: 0.8, top: 50, prize: [1800, 1000, 600], color: '#0f7f86',
  },
  {
    id: 'moha', en: 'Sonapur Grand Race', bn: 'সোনাপুর মহারেস', note: 'The whole of Sonapur in one go: bazar, highway, villages, town and bridge.', kind: 'Endurance', loop: true, laps: 1,
    way: [['bandh2', 0.12], ['bandh1', 0.5], ['bazarSt', 0.5], ['north2', 0.5], ['north1', 0.5], ['z20', 0.5], ['x11', 0.5], ['z11', 0.5], ['x02', 0.5], ['z02', 0.5], ['z03', 0.5], ['x04', 0.5], ['x14', 0.5], ['cityS', 0.5], ['village1', 0.5]], rivals: 5, skill: 0.90, top: 60, prize: [3000, 1800, 1000], color: '#7c1717',
  },
];

export const RIVAL_NAMES = [['Kalam', 'কালাম'], ['Babul', 'বাবুল'], ['Liton', 'লিটন'], ['Sohel', 'সোহেল'], ['Mithu', 'মিঠু'], ['Ratan', 'রতন'], ['Shamim', 'শামীম'], ['Faruk', 'ফারুক']];
export const RIVAL_PAINT = [{ body: '#a3271d', trim: '#e2b13c' }, { body: '#1c4f95', trim: '#e8c65a' }, { body: '#c58a14', trim: '#8f1d18' }, { body: '#0f7f86', trim: '#e9dfc0' }, { body: '#d8d2c0', trim: '#a3271d' }];

// ------------------------------------------------------------------ garage
export const UPGRADES = [
  { id: 'motor', en: 'Motor', bn: 'মোটর', note: 'Harder pull off the line', tune: 'power', step: 0.10, price: 300 },
  { id: 'top', en: 'Gearing', bn: 'গিয়ার', note: 'Higher top speed', tune: 'top', step: 0.05, price: 350 },
  { id: 'tyres', en: 'Tyres', bn: 'টায়ার', note: 'More grip on every surface', tune: 'grip', step: 0.055, price: 260 },
  { id: 'brakes', en: 'Brakes', bn: 'ব্রেক', note: 'Stops sooner', tune: 'brake', step: 0.10, price: 180 },
  { id: 'battery', en: 'Battery', bn: 'ব্যাটারি', note: 'Longer boost', tune: 'boost', step: 0.10, price: 240 },
  { id: 'armour', en: 'Steel guard', bn: 'লোহার গার্ড', note: 'Shrugs off knocks', tune: 'armour', step: 0.10, price: 220 },
];
export const LEVELS = 5;
/** Price of level n (1..5): each step costs well over half as much again. */
export const upgradePrice = (u, n) => Math.round((u.price * 1.75 ** (n - 1)) / 10) * 10;

export const PAINTS = [
  { id: 'bottle', hex: '#127652', en: 'Bottle green', bn: 'বোতল সবুজ', free: true }, { id: 'red', hex: '#a3271d', en: 'Signal red', bn: 'লাল', free: true }, { id: 'blue', hex: '#1c4f95', en: 'River blue', bn: 'নদী নীল', free: true },
  { id: 'marigold', hex: '#c58a14', en: 'Marigold', bn: 'গাঁদা' }, { id: 'peacock', hex: '#0f7f86', en: 'Peacock', bn: 'ময়ূর' }, { id: 'brick', hex: '#b5532a', en: 'Brick', bn: 'ইট' },
  { id: 'banana', hex: '#6d942c', en: 'Banana leaf', bn: 'কলাপাতা' }, { id: 'rani', hex: '#a82a5c', en: 'Rani pink', bn: 'রানি গোলাপি' }, { id: 'brinjal', hex: '#4b2456', en: 'Brinjal', bn: 'বেগুনি' },
  { id: 'sky', hex: '#6d9fb8', en: 'Winter sky', bn: 'আকাশি' }, { id: 'rice', hex: '#d8d2c0', en: 'Rice', bn: 'চাল সাদা' }, { id: 'lamp', hex: '#22262b', en: 'Lamp black', bn: 'কাজল কালো' },
];
export const TRIMS = [
  { id: 'gold', hex: '#d8a531', en: 'Gold' }, { id: 'red', hex: '#a3271d', en: 'Red' }, { id: 'cream', hex: '#e9dfc0', en: 'Cream' }, { id: 'green', hex: '#214f3a', en: 'Green' }, { id: 'blue', hex: '#1c4f95', en: 'Blue' }, { id: 'silver', hex: '#c3c7c8', en: 'Silver' },
];
export const ARTS = [
  { id: 'river', en: 'River scene', bn: 'নদীর দৃশ্য', free: true }, { id: 'peacock', en: 'Peacock', bn: 'ময়ূর' }, { id: 'flowers', en: 'Flowers', bn: 'ফুল' }, { id: 'plain', en: 'Plain', bn: 'সাদামাটা', free: true },
];
export const PAINT_PRICE = 150, ART_PRICE = 250, HORN_PRICE = 120;

// ------------------------------------------------------------------ feats
/** goal > 1 shows a count. Rewards are paid once. */
export const FEATS = [
  { id: 'fare1', en: 'First fare', bn: 'প্রথম যাত্রী', note: 'Deliver a passenger on time', pay: 50 },
  { id: 'fare10', en: 'Regular driver', bn: 'নিয়মিত চালক', note: 'Deliver 10 passengers', goal: 10, pay: 200 },
  { id: 'fare40', en: 'Pride of the stand', bn: 'স্ট্যান্ডের গর্ব', note: 'Deliver 40 passengers', goal: 40, pay: 800 },
  { id: 'smooth', en: 'Not one egg', bn: 'একটাও ডিম ভাঙেনি', note: 'Finish a fare of 1 km or more without a knock', pay: 200 },
  { id: 'nightfare', en: 'Night shift', bn: 'রাতের পালা', note: 'Deliver a passenger after dark', pay: 150 },
  { id: 'kmh200', en: 'Faster than the bus', bn: 'বাসের আগে', note: 'Reach 200 km/h', pay: 100 },
  { id: 'kmh250', en: 'Pagla driver', bn: 'পাগলা ড্রাইভার', note: 'Reach 250 km/h', pay: 200 },
  { id: 'kmh300', en: 'Three hundred', bn: 'তিনশো', note: 'Reach 300 km/h', pay: 500 },
  { id: 'river', en: 'No ferry needed', bn: 'খেয়া লাগে না', note: 'Jump the river, bank to bank', pay: 500 },
  { id: 'air2', en: 'Kite', bn: 'ঘুড়ি', note: 'Stay in the air for 2 seconds', pay: 150 },
  { id: 'ramps', en: 'Plank inspector', bn: 'তক্তা পরিদর্শক', note: 'Jump every timber ramp', goal: 7, pay: 400 },
  { id: 'near5', en: 'By a hair', bn: 'চুল পরিমাণ', note: '5 near misses in one combo', goal: 5, pay: 250 },
  { id: 'drift', en: 'Round the bend', bn: 'মোড় ঘোরা', note: 'Hold one drift for 60 metres', pay: 200 },
  { id: 'combo8', en: 'Eight in a row', bn: 'একটানা আট', note: 'Reach a x8 multiplier', goal: 8, pay: 300 },
  { id: 'oncoming', en: 'Wrong side', bn: 'উল্টো পথে', note: '10 seconds in the oncoming lane above 80 km/h', goal: 10, pay: 200 },
  { id: 'haat', en: 'Market day', bn: 'হাটের দিন', note: 'Drive right through the haat', pay: 200 },
  { id: 'smash10', en: 'Sorry, sorry, sorry', bn: 'দুঃখিত ভাই', note: 'Break 10 things in one combo', goal: 10, pay: 250 },
  { id: 'hay', en: 'Needle hunter', bn: 'খড়ের গাদায়', note: 'Plough through 12 straw stacks', goal: 12, pay: 200 },
  { id: 'cross', en: 'End to end', bn: 'এপার ওপার', note: 'Cross the whole map without a tow or a reset', pay: 600 },
  { id: 'train', en: 'Beat the train', bn: 'ট্রেনের আগে', note: 'Cross the line just ahead of a train', pay: 400 },
  { id: 'win', en: 'First past the gate', bn: 'সবার আগে', note: 'Win a race', pay: 300 },
  { id: 'gold', en: 'Seven golds', bn: 'সাত সোনা', note: 'Gold in every race', goal: 7, pay: 2500 },
  { id: 'places', en: 'Knows every lane', bn: 'সব গলি চেনা', note: 'Discover every place', goal: 0, pay: 1000 },
  { id: 'maxed', en: 'Built like a truck', bn: 'ট্রাকের মতো', note: 'Take one upgrade to level 5', goal: 5, pay: 500 },
];

export const TIMES = [
  { id: 'morning', hour: 9.3, en: 'Morning haze', bn: 'কুয়াশা সকাল' }, { id: 'noon', hour: 12.5, en: 'Noon', bn: 'দুপুর' }, { id: 'golden', hour: 16.7, en: 'Golden hour', bn: 'বিকেল' },
  { id: 'dusk', hour: 17.9, en: 'Dusk', bn: 'সন্ধ্যা' }, { id: 'night', hour: 21, en: 'Night', bn: 'রাত' }, { id: 'cycle', hour: null, en: 'Slow day cycle', bn: 'দিন-রাত' },
];

const DIGITS = '০১২৩৪৫৬৭৮৯';
/** 1234 -> ১২৩৪ */
export const bnNum = (n) => String(n).replace(/\d/g, (d) => DIGITS[d]);
