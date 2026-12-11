import { describe, expect, it } from 'vitest';
import { compatibility } from './compat';
import { parseImport } from './backup';
import { yearSummary } from './wrapped';
import type { Album } from '../types';

const album = (o: Partial<Album>): Album => ({
  id: 'x', spotifyId: 's', name: 'N', artist: 'A', coverUrl: '', spotifyUrl: '', genre: 'Rock', rating: null, addedAt: '2026-03-01T00:00:00Z', ...o,
});

describe('compatibility', () => {
  it('100 % pour deux collections identiques, 0 % sans rien en commun', () => {
    const a = [album({ spotifyId: '1' })];
    expect(compatibility(a, a).score).toBe(100);
    expect(compatibility(a, [album({ spotifyId: '2', genre: 'Jazz' })]).score).toBe(0);
  });
});

describe('parseImport', () => {
  it('garde les entrées valides, applique les défauts, rejette un fichier invalide', () => {
    const out = parseImport(JSON.stringify([{ spotifyId: 'a', name: 'X' }, { name: 'sans id' }]));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ genre: 'Autre', rating: null });
    expect(() => parseImport('{}')).toThrow();
  });
});

describe('yearSummary', () => {
  it("résume l'année, ignore la wishlist et les autres années", () => {
    const list = [
      album({ id: '1', genre: 'Jazz', rating: 5 }),
      album({ id: '2', genre: 'Jazz', rating: 3 }),
      album({ id: '3', genre: 'Rock', wishlist: true }),
      album({ id: '4', addedAt: '2025-01-01T00:00:00Z' }),
    ];
    const s = yearSummary(list, 2026)!;
    expect(s).toMatchObject({ count: 2, topGenre: 'Jazz', avg: 4 });
    expect(s.best?.id).toBe('1');
    expect(yearSummary(list, 2020)).toBeNull();
  });
});
