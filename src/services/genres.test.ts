import { describe, expect, it } from 'vitest';
import { genreOf, pickGenre, rapOrigin, voteGenre } from './genres';

describe('genreOf', () => {
  it('classe les noms de genres iTunes (accents, slashs)', () => {
    expect(genreOf('Hip-hop/Rap')).toBe('Hip-Hop');
    expect(genreOf('Électronique')).toBe('Electro');
    expect(genreOf('R&B/Soul')).toBe('R&B');
    expect(genreOf('Variété française')).toBe('Pop');
    expect(genreOf('Rock indépendant')).toBe('Indie');
    expect(genreOf('Afro-fusion')).toBe('Afrobeats');
    expect(genreOf('Bandes originales')).toBeNull();
    expect(genreOf('dance-pop')).toBe('Pop');
    expect(genreOf('electropop')).toBe('Pop');
    expect(genreOf('electro house')).toBe('House');
  });
});

describe('voteGenre', () => {
  it('prend le genre majoritaire et ignore ce qui ne se classe pas', () => {
    expect(voteGenre(['Pop', 'Dance', 'Dance', 'Méditation'])).toBe('Electro');
    expect(voteGenre(['Méditation'])).toBeNull();
    expect(voteGenre([])).toBeNull();
  });
  it('en mode strict, refuse une égalité ou une seule voix', () => {
    expect(voteGenre(['Pop', 'Dance'], true)).toBeNull();
    expect(voteGenre(['Pop'], true)).toBeNull();
    expect(voteGenre(['Pop', 'Pop', 'Dance'], true)).toBe('Pop');
  });
});

describe('pickGenre (tags MusicBrainz)', () => {
  it('prend le tag le plus voté qui correspond', () => {
    expect(pickGenre([{ name: 'seen live', count: 9 }, { name: 'electronic', count: 5 }, { name: 'rock', count: 3 }])).toBe('Electro');
  });
  it('additionne les votes et départage une égalité par la règle la plus spécifique', () => {
    expect(pickGenre([{ name: 'reggae', count: 1 }, { name: 'dancehall', count: 1 }, { name: 'afrobeats', count: 1 }, { name: 'afro fusion', count: 1 }])).toBe('Afrobeats');
    expect(pickGenre([{ name: 'jazz rap', count: 12 }, { name: 'hip hop', count: 18 }, { name: 'west coast hip hop', count: 10 }])).toBe('Hip-Hop');
  });
  it('distingue rap français, trap et hip-hop', () => {
    expect(pickGenre([{ name: 'french hip hop', count: 4 }])).toBe('Rap FR');
    expect(pickGenre([{ name: 'trap', count: 4 }])).toBe('Trap');
    expect(pickGenre([{ name: 'hip hop', count: 4 }])).toBe('Hip-Hop');
  });
  it('renvoie Autre sans tag reconnu', () => {
    expect(pickGenre([])).toBe('Autre');
    expect(pickGenre([{ name: 'grammy winner', count: 2 }])).toBe('Autre');
  });
});

describe('rapOrigin', () => {
  it('Rap FR pour les pays francophones ou un tag french, sinon Rap US', () => {
    expect(rapOrigin({ country: 'FR', tags: [] })).toBe('Rap FR');
    expect(rapOrigin({ country: 'BE', tags: [] })).toBe('Rap FR');
    expect(rapOrigin({ country: 'CA', tags: [{ name: 'french hip hop', count: 1 }] })).toBe('Rap FR');
    expect(rapOrigin({ country: 'US', tags: [] })).toBe('Rap US');
    expect(rapOrigin({ country: 'GB', tags: [] })).toBe('Rap US');
    expect(rapOrigin({ country: null, tags: [] })).toBe('Rap US');
  });
});
