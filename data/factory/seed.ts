/**
 * Seeded random data. Every run logs its seed (see `Seed.label`); rerun with TEST_DATA_SEED=<n> to replay the
 * exact same "random" values when a failure needs reproducing.
 */
function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = ['alpha', 'bravo', 'delta', 'ember', 'harbor', 'juniper', 'lumen', 'meadow', 'nimbus', 'orbit', 'quartz', 'summit', 'tundra', 'willow'];

export class Seed {
  private static value: number =
    process.env.TEST_DATA_SEED && /^\d+$/.test(process.env.TEST_DATA_SEED) ? Number(process.env.TEST_DATA_SEED) : Date.now() % 1_000_000_000;

  /** Text for reports / annotations, e.g. "TEST_DATA_SEED=123456". */
  static get label(): string {
    return `TEST_DATA_SEED=${Seed.value}`;
  }

  static get current(): number {
    return Seed.value;
  }

  /** New generator. Same seed + same salt => same sequence. */
  static rng(salt = ''): () => number {
    let h = Seed.value;
    for (const c of salt) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    return mulberry32(h);
  }

  static pick<T>(rng: () => number, items: readonly T[]): T {
    return items[Math.floor(rng() * items.length)];
  }

  /** `count` random words joined by spaces (letters only, safe for every CMS text field). */
  static words(rng: () => number, count = 3): string {
    return Array.from({ length: count }, () => Seed.pick(rng, WORDS)).join(' ');
  }
}
