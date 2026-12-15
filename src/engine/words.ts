import { type Rng, pick } from './rng';

/** Everyday English, chosen to flow naturally when strung together. */
export const COMMON = `
the of and to in is you that it he was for on are as with his they at be this have from or one had by
word but not what all were we when your can said there use an each which she do how their if will up
other about out many then them these so some her would make like him into time has look two more write
go see number no way could people my than first water been call who oil its now find long down day did
get come made may part over new sound take only little work know place year live me back give most very
after thing our just name good sentence man think say great where help through much before line right
too mean old any same tell boy follow came want show also around form three small set put end does
another well large must big even such because turn here why ask went men read need land different home
us move try kind hand picture again change off play spell air away animal house point page letter
mother answer found study still learn should world high every near add food between own below country
plant last school father keep tree never start city earth eye light thought head under story saw left
few while along might close something seem next hard open example begin life always those both paper
together got group often run important until children side feet car mile night walk white sea began
grow took river four carry state once book hear stop without second later miss idea enough eat face
watch far real almost let above girl sometimes mountain cut young talk soon list song being leave
family morning quiet gentle slow soft warm calm early simple clear bright still slowly open window
`.trim().split(/\s+/);

/** Botanical vocabulary — the garden's own language. */
export const BOTANICAL = `
bloom petal stem leaf seed root moss fern sprout bud blossom meadow garden willow clover daisy tulip
poppy cosmos lavender orchid lily iris violet thistle sage thyme basil mint rosemary ivy vine branch
bough grove orchard pollen nectar dew rain soil loam bark acorn maple cedar pine birch aspen hazel
juniper heather foxglove primrose bluebell marigold peony dahlia aster yarrow sorrel bramble hedgerow
wildflower greenhouse trellis canopy sapling spring summer autumn winter season morning sunlight shade
breeze field petals unfold flourish tendril chlorophyll photosynthesis germinate perennial
`.trim().split(/\s+/);

/** Public-domain passages (authors published before 1929). */
export const PASSAGES: { text: string; source: string }[] = [
  { text: 'Adopt the pace of nature: her secret is patience.', source: 'Ralph Waldo Emerson' },
  { text: 'I believe a leaf of grass is no less than the journey-work of the stars.', source: 'Walt Whitman' },
  { text: 'In every walk with nature one receives far more than he seeks.', source: 'John Muir' },
  { text: 'Heaven is under our feet as well as over our heads.', source: 'Henry David Thoreau' },
  { text: 'To see a world in a grain of sand and a heaven in a wild flower, hold infinity in the palm of your hand and eternity in an hour.', source: 'William Blake' },
  { text: 'To make a prairie it takes a clover and one bee, one clover, and a bee, and revery. The revery alone will do, if bees are few.', source: 'Emily Dickinson' },
  { text: 'I wandered lonely as a cloud that floats on high over vales and hills, when all at once I saw a crowd, a host, of golden daffodils.', source: 'William Wordsworth' },
  { text: "There's rosemary, that's for remembrance; pray, love, remember: and there is pansies, that's for thoughts.", source: 'William Shakespeare' },
  { text: 'The poetry of earth is never dead.', source: 'John Keats' },
  { text: 'Who has seen the wind? Neither I nor you: but when the leaves hang trembling, the wind is passing through.', source: 'Christina Rossetti' },
  { text: 'If you look the right way, you can see that the whole world is a garden.', source: 'Frances Hodgson Burnett' },
  { text: 'Where you tend a rose, my lad, a thistle cannot grow.', source: 'Frances Hodgson Burnett' },
  { text: 'Live in each season as it passes; breathe the air, drink the drink, taste the fruit, and resign yourself to the influence of the earth.', source: 'Henry David Thoreau' },
  { text: 'I would rather sit on a pumpkin and have it all to myself, than be crowded on a velvet cushion.', source: 'Henry David Thoreau' },
  { text: 'Flower in the crannied wall, I pluck you out of the crannies, I hold you here, root and all, in my hand.', source: 'Alfred Tennyson' },
  { text: 'Hope is the thing with feathers that perches in the soul, and sings the tune without the words, and never stops at all.', source: 'Emily Dickinson' },
  { text: 'Earth laughs in flowers.', source: 'Ralph Waldo Emerson' },
  { text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life.', source: 'Henry David Thoreau' },
];

export type ContentKind = 'words' | 'passages';

export interface WordSource {
  next(): string;
  /** Attribution for the passage the given word index belongs to, if any. */
  sourceAt?(index: number): string | undefined;
}

export function createWordSource(kind: ContentKind, rng: Rng): WordSource {
  if (kind === 'passages') {
    const order = [...PASSAGES.keys()].sort(() => rng() - 0.5);
    let p = 0;
    let queue: string[] = [];
    let produced = 0;
    const spans: { start: number; source: string }[] = [];
    return {
      next() {
        if (queue.length === 0) {
          const passage = PASSAGES[order[p % order.length]];
          p++;
          queue = passage.text.split(/\s+/);
          spans.push({ start: produced, source: passage.source });
        }
        produced++;
        return queue.shift()!;
      },
      sourceAt(index) {
        let found: string | undefined;
        for (const s of spans) if (s.start <= index) found = s.source;
        return found;
      },
    };
  }

  const recent: string[] = [];
  return {
    next() {
      let w = '';
      for (let tries = 0; tries < 8; tries++) {
        w = rng() < 0.22 ? pick(rng, BOTANICAL) : pick(rng, COMMON);
        if (!recent.includes(w)) break;
      }
      recent.push(w);
      if (recent.length > 12) recent.shift();
      return w;
    },
  };
}
