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

export interface WordSource {
  next(): string;
}

/** An endless, gently varied stream of lowercase words. */
export function createWordSource(rng: Rng): WordSource {
  const recent: string[] = [];
  return {
    next() {
      let w = '';
      for (let tries = 0; tries < 8; tries++) {
        w = rng() < 0.28 ? pick(rng, BOTANICAL) : pick(rng, COMMON);
        if (!recent.includes(w)) break;
      }
      recent.push(w);
      if (recent.length > 12) recent.shift();
      return w;
    },
  };
}
