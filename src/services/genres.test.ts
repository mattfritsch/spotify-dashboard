import { describe, expect, it } from 'vitest';
import { pickGenre } from './genres';

describe('pickGenre', () => {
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
