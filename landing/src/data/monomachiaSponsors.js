import partners from './partners';

const existingLink = (name) => partners.find((partner) => partner.name === name)?.href;

// The event roster is separate from the guild partners shown on the homepage.
export const monomachiaSponsors = [
  { name: 'Manzini Swordmaker', file: 'manza' },
  { name: 'Canto do Aço', file: 'canto_do_aco' },
  { name: 'Flèche Brasil', file: 'fleche' },
  { name: 'Sparring Gloves', file: 'sparring_glove' },
  { name: 'SIGI Forge', file: 'sigi' },
  { name: 'SPES Historical Fencing Gear', file: 'spes' },
  { name: 'Golpe de Estado', file: 'golpe_de_estado' },
  { name: 'CHFG', file: 'chfg' },
  { name: 'Choldra Boldra', file: 'choldra' },
  { name: 'Gabriel Balassone Nutricionista', file: 'gabriel_nutricionista' },
  { name: 'Haft Arms', file: 'haft' },
  { name: 'Hidromel Antara', file: 'hidromel_antara' },
  { name: 'Wukusi Armory', file: 'wukusi' },
].map(({ name, file }) => ({
  name,
  href: existingLink(name),
  logo: `/logos/patrociniobanner__${file}.svg`,
}));
