import { formatReleaseDate, isUpcomingRelease } from './release-date.js';

describe('formatReleaseDate', () => {
  it('exibe o mesmo dia da data recebida sem conversao de fuso', () => {
    expect(formatReleaseDate('2026-12-02')).toBe('02/12/2026');
    expect(formatReleaseDate('2026-02-30')).toBeNull();
    expect(formatReleaseDate(null)).toBeNull();
  });
});

describe('isUpcomingRelease', () => {
  const today = new Date(2026, 11, 1, 18);

  it('identifica filmes e series com data futura', () => {
    expect(
      isUpcomingRelease(
        { media_type: 'movie', release_date: '2026-12-02' },
        today
      )
    ).toBe(true);
    expect(
      isUpcomingRelease(
        { media_type: 'tv', first_air_date: '2027-01-01' },
        today
      )
    ).toBe(true);
  });

  it('nao considera futuros titulos de hoje, anteriores ou sem data valida', () => {
    for (const release_date of [
      '2026-12-01',
      '2026-11-30',
      null,
      '2026-02-30'
    ]) {
      expect(
        isUpcomingRelease({ media_type: 'movie', release_date }, today)
      ).toBe(false);
    }
  });
});
