// Who wears what. Paint names are those of src/wardrobe/GearPaint.ts; `kit` overrides them for a character with a kit of their own.
const male = (muscle, extra = {}) => ({ 'macrodetails/universal-male-young-maxmuscle-averageweight': muscle, 'macrodetails/universal-male-young-averagemuscle-averageweight': 1 - muscle, ...extra });
const female = (extra = {}) => ({ 'macrodetails/universal-female-young-averagemuscle-averageweight': .6, 'macrodetails/universal-female-young-maxmuscle-minweight': .4, ...extra });
const both = (name, k) => ({ [name.replace('*', 'l')]: k, [name.replace('*', 'r')]: k });
const smile = { 'mouth/mouth-angles-up': .35, 'mouth/mouth-dimples-in': .2 };
export const GEAR = { trim: 0xf4f9ff, tick: 0xf6f0ff, print: 0xfffbf2, printEdge: 0xff822d, shorts: 0x22306b, side: 0xff8a1e, sideEdge: 0xecf4ff, upper: 0xe9ecff, accent: 0x1c55d8, heel: 0xff7a1c, frame: 0xf4611c, frameInsert: 0x2b3550 };
const MAN = { top: 'male_casualsuit06', skin: 'asian-male', eyes: 'brown', brows: 'eyebrow010', lashes: 'eyelashes02', shirt: 0x1675e0, tone: 0xf3ddcd };
const WOMAN = { ...MAN, top: 'female_casualsuit02', skin: 'asian-female', brows: 'eyebrow001', lashes: 'eyelashes01' };
export const LOOKS = {
  kai: { ...MAN, shape: male(.75, { 'macrodetails/asian-male-young': .7, 'macrodetails/caucasian-male-young': .3, 'chin/chin-width-incr': .25, 'nose/nose-width1-decr': .4, ...smile }), hair: 'short02', hairColor: 0x2e2c30, band: { paint: 0x1f55b8, trim: 0xf4f9ff }, number: '7' },
  jerry: { ...MAN, shape: male(.55, { 'macrodetails/caucasian-male-young': .75, 'macrodetails/asian-male-young': .25, 'head/head-oval': .5, 'chin/chin-prominent-incr': .3, ...both('cheek/*-cheek-bones-incr', .3), ...smile }), skin: 'caucasian-male', tone: 0xfbeee6, hair: 'short02', hairColor: 0xb59a86, eyes: 'brownlight', brows: 'eyebrow006', number: '1' },
  mai: { ...WOMAN, shape: female({ 'macrodetails/asian-female-young': .85, 'macrodetails/caucasian-female-young': .15, 'head/head-oval': .3, ...smile }), hair: 'ponytail01', hairColor: 0x55433c, number: '9' },
  bona: { ...WOMAN, shape: female({ 'macrodetails/asian-female-young': .6, 'macrodetails/caucasian-female-young': .4, 'head/head-round': .4, ...both('eyes/*-eye-scale-incr', .3), ...smile }), hair: 'bob02', hairColor: 0x8fc4ee, browColor: 0x3b4a5c, eyes: 'bluegreen', number: '5' },
  // The last four keep their kits and accessories; the faces are invented and resemble no real person.
  so10: { ...MAN, shape: male(.6, { 'macrodetails/caucasian-male-young': 1, 'head/head-square': .4, 'nose/nose-scale-vert-incr': .3 }), skin: 'caucasian-male', tone: 0xfbeee6, hair: 'short02', hairColor: 0x8a7262, brows: 'eyebrow006', number: '10',
    shirt: 0x17161d, cuff: 0xe0357f, kit: { print: 0x37323f, printEdge: 0xfffbf2, shorts: 0x17161d, side: 0xe0357f, sideEdge: 0xf4f2f8, accent: 0xe0357f, heel: 0x17161d, frame: 0xe0357f, frameInsert: 0x17161d } },
  so9: { ...MAN, shape: male(.9, { 'macrodetails/caucasian-male-young': .8, 'macrodetails/african-male-young': .2, 'head/head-rectangular': .3, 'chin/chin-width-incr': .4 }), skin: 'caucasian-male', tone: 0xfbeee6, hair: 'short01', hairColor: 0x4a4038, number: '9',
    shirt: 0xe23a63, sleeve: 0x4a2436, cuff: 0x5a2a3a, kit: { print: null, printEdge: null, shorts: 0x2a1a22, side: 0x4a2436, sideEdge: 0x5a2a3a, accent: 0xe23a63, heel: 0x2a1a22, frame: 0xf4f2f8, frameInsert: 0xe23a63 } },
  pewpew: { ...MAN, shape: male(.3, { 'macrodetails/asian-male-young': 1, 'head/head-round': .3, ...smile }), hair: 'short01', hairColor: 0x3a3634, glasses: true, top: 'male_casualsuit02', knit: true,
    shirt: 0x9c7552, cuff: 0x86623f, kit: { print: null, printEdge: null, shorts: 0x2a2f3c, side: 0x9c7552, sideEdge: 0xf0dfc6, accent: 0x9c7552, heel: 0x2a2f3c, frame: 0xf0dfc6, frameInsert: 0x9c7552 } },
  xemesis: { ...MAN, shape: { 'macrodetails/asian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-maxweight': 1, 'torso/torso-scale-depth-incr': 1, 'stomach/stomach-tone-decr': .6, 'head/head-round': .5, ...smile }, hair: 'short01', hairColor: 0x3a3634, helmet: true, top: 'male_casualsuit05', trousers: true, camo: true, stature: .88,
    shirt: 0x607042, kit: { print: null, printEdge: null, shorts: 0x607042, side: null, sideEdge: null, upper: 0x5c7350, accent: 0x2a5a44, heel: 0x5b3d2e, frame: 0xd2232a, frameInsert: 0xf2c230 } },
};

/** People in the stands and the match officials: body, clothes and how they sit. Their tops are dyed per seat, so `shirt` stays white. */
const JEANS = { trousers: true, shirt: 0xffffff, plain: true };
const MEN = [['asian-male', 'short02', 0x2e2a2c, .4], ['caucasian-male', 'short01', 0x6b4a34, .6], ['asian-male', 'short04', 0x352d2b, .2]], WOMEN = [['ponytail01', 0x3a2f2c], ['bob02', 0x5a3a2a], ['long01', 0x2f2828]];
const face = race => race === 'asian-male' ? { 'macrodetails/asian-male-young': 1 } : { 'macrodetails/caucasian-male-young': 1 };
export const CROWD = [
  ...MEN.map(([skin, hair, hairColor, muscle], i) => ({ ...MAN, ...JEANS, skin, hair, hairColor, shape: male(muscle, { ...face(skin), ...smile }), top: ['male_casualsuit06', 'male_casualsuit04', 'male_casualsuit02'][i], pose: ['lap', 'cheer', 'lean'][i] })),
  ...WOMEN.map(([hair, hairColor], i) => ({ ...WOMAN, ...JEANS, hair, hairColor, shape: female({ 'macrodetails/asian-female-young': 1, ...smile }), top: ['female_casualsuit02', 'female_casualsuit01', 'female_casualsuit02'][i], pose: ['clap', 'lap', 'wave'][i] })),
  // Officials share one polo; Spectators.ts deals them out in this order, so neighbours never match.
  { ...MAN, ...JEANS, official: true, hair: 'short02', hairColor: 0x2e2a2c, shape: male(.4, { ...face('asian-male') }), pose: 'lap' },
  { ...WOMAN, ...JEANS, official: true, hair: 'ponytail01', hairColor: 0x5a3a2a, shape: female({ 'macrodetails/asian-female-young': 1 }), pose: 'attend' },
  { ...MAN, ...JEANS, official: true, skin: 'caucasian-male', hair: 'short01', hairColor: 0x66615b, shape: male(.6, { ...face('caucasian-male') }), pose: 'aside' },
];
