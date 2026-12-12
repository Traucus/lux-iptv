import { describe, it, expect } from 'vitest';
import { preprocessTitle } from '../../../../src/main/services/tmdb/preprocess';

describe('preprocessTitle', () => {
  it.each([
    ['Ad Astra (2019) 4K', 'Ad Astra', 2019],
    ['2012', '2012', null],
    ['2012 - 2009', '2012 - 2009', null],
    ['"Sr."', 'Sr.', null],
    ['“Sr.” (2023)', 'Sr.', 2023],
    ['Dune 2021', 'Dune', 2021],
    ['Dune - 2021 FHD', 'Dune', 2021],
    ['Blade Runner 2049', 'Blade Runner 2049', null],
    ['Matrix [1080p] [x264]', 'Matrix', null],
    ['The.Matrix.1999.1080p.BluRay.x264', 'The Matrix', 1999],
    ['Breaking Bad S01E02 Gato en la bolsa', 'Breaking Bad', null],
    ['Interestelar (2014) LATINO', 'Interestelar', 2014],
    ['ES | La Casa de Papel', 'La Casa de Papel', null],
    ["Ocean's Eleven (2001)", "Ocean's Eleven", 2001],
    ['Avatar (Extended) (2009) 4K HDR', 'Avatar', 2009],
    ['Cam', 'Cam', null],
    ['007 - Spectre', '007 - Spectre', null],
    ['Amélie (2001) [SUB]', 'Amélie', 2001],
  ])('%s -> %s / %s', (name, title, year) => {
    expect(preprocessTitle(name)).toMatchObject({ title, year });
  });

  it('keeps a trailing year as a title candidate, not a parenthesized one', () => {
    expect(preprocessTitle('Wonder Woman 1984')).toEqual({
      title: 'Wonder Woman',
      year: 1984,
      titleWithYear: 'Wonder Woman 1984',
    });
    expect(preprocessTitle('Ad Astra (2019)').titleWithYear).toBeNull();
    expect(preprocessTitle('2012').titleWithYear).toBeNull();
  });
});
