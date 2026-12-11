import { describe, expect, it } from 'vitest';
import { genreOf, pickGenre, voteGenre } from './genres';

describe('genreOf', () => {
  it('classe les noms de genres iTunes (accents, slashs)', () => {
    expect(genreOf('Hip-hop/Rap')).toBe('Hip-Hop');
    expect(genreOf('Électronique')).toBe('Electro');
    expect(genreOf('R&B/Soul')).toBe('R&B');
    expect(genreOf('Variété française')).toBe('Pop');
    expect(genreOf('Rock indépendant')).toBe('Indie');
    expect(genreOf('Afro-fusion')).toBe('Afrobeats');
    expect(genreOf('Bandes originales')).toBeNull();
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
