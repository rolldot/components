/** Even noise, the same one here and on the graphics card: the pile is modelled with it and lit with it. */
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffffff) / 0xffffff;
};
const bend = (f: number) => f * f * f * (f * (f * 6 - 15) + 10);
/** From 0 to 1. Repeats along x after `round` steps. */
const noise = (x: number, y: number, round: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [f, g] = [bend(x - i), bend(y - j)];
  const row = (k: number) => {
    const at = (q: number) => hash(((q % round) + round) % round, k);
    return at(i) + (at(i + 1) - at(i)) * f;
  };
  return row(j) + (row(j + 1) - row(j)) * g;
};

/** Tufts for every turn of the roller, for a radius of 1. */
const TUFTS = [70, 170] as const;
/** Height of the pile, from 0 to 1: `u` once round the roller, `y` along it. */
export const pile = (u: number, y: number, r: number) => {
  const turn = 2 * Math.PI * r;
  const part = (k: number, by: number) => {
    const n = Math.round(k * r);
    return noise(u * n, (y * n * by) / turn, n);
  };
  return 0.6 * part(TUFTS[0], 1.7) + 0.4 * part(TUFTS[1], 1.6);
};

export const NOISE = `
float hash(ivec2 p){ uint h = uint(p.x) * 374761393u ^ uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 0xffffffu) / 16777215.; }
vec2 bend(vec2 f){ return f*f*f*(f*(f*6.-15.)+10.); }
float n2(vec2 x){ vec2 i = floor(x), f = bend(x - i); ivec2 k = ivec2(i);
  return mix(mix(hash(k), hash(k + ivec2(1,0)), f.x), mix(hash(k + ivec2(0,1)), hash(k + ivec2(1,1)), f.x), f.y); }
float round2(vec2 x, int r){ vec2 i = floor(x), f = bend(x - i); ivec2 k = ivec2(i); int a = ((k.x % r) + r) % r, b = (a + 1) % r;
  return mix(mix(hash(ivec2(a, k.y)), hash(ivec2(b, k.y)), f.x), mix(hash(ivec2(a, k.y + 1)), hash(ivec2(b, k.y + 1)), f.x), f.y); }
vec2 slant(ivec2 p){ uint h = uint(p.x) * 374761393u ^ uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return vec2(h & 0xffffu, (h * 1103515245u + 12345u) >> 16) / 32767.5 - 1.; }
// Smoother than the one above, and turned, so that nothing on the wall lines up like cloth.
const mat2 TURN = mat2(.8, .6, -.6, .8);
float g2(vec2 x){ vec2 i = floor(x), f = x - i, u = bend(f); ivec2 k = ivec2(i);
  return .5 + .72 * mix(mix(dot(slant(k), f), dot(slant(k + ivec2(1,0)), f - vec2(1,0)), u.x), mix(dot(slant(k + ivec2(0,1)), f - vec2(0,1)), dot(slant(k + ivec2(1,1)), f - vec2(1,1)), u.x), u.y); }
float web(vec2 x){ return 1. - abs(2. * g2(x) - 1.) * 1.6; }
`;
/** The pile once more, with threads finer than the body has corners for. */
export const PILE_NOISE = `
float tuft(vec2 u, float r, float k, float by){ float n = floor(k * r + .5); return round2(vec2(u.x * n, u.y * n * by / (6.2831853 * r)), int(n)); }
float pile(vec2 u, float r){ return .6 * tuft(u, r, ${TUFTS[0]}., 1.7) + .4 * tuft(u, r, ${TUFTS[1]}., 1.6); }
float threads(vec2 u, float r){ return tuft(u, r, 260., 2.2) * .6 + tuft(u, r, 560., 1.9) * .4; }
`;
