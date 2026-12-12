import { describe, it, expect } from 'vitest';
import { cleanEpisodeTitle, isGenericEpisodeName } from '../../../src/shared/catalog-naming';

describe('isGenericEpisodeName', () => {
  it('is true for placeholder names and empty values', () => {
    for (const name of ['Episodio 3', 'Episode 12', 'Capítulo 4', 'capitulo 4', 'Ep. 2', '  EPISODIO 10 ', '', null, undefined]) {
      expect(isGenericEpisodeName(name)).toBe(true);
    }
  });

  it('is false for real titles', () => {
    for (const name of ['El regreso', 'Episodio 3: El regreso', 'Pilot', '3 episodios después']) {
      expect(isGenericEpisodeName(name)).toBe(false);
    }
  });
});

const AANG = 'Avatar: La leyenda de Aang';

describe('cleanEpisodeTitle', () => {
  it('drops the series name and the SxxEyy code (spec example)', () => {
    expect(cleanEpisodeTitle('Avatar: La leyenda de Aang - S01E01 - El muchacho en el iceberg', AANG, 1)).toBe(
      'El muchacho en el iceberg',
    );
  });

  it('falls back to "Capítulo N" when only the series and code remain (spec example)', () => {
    expect(cleanEpisodeTitle('Avatar: La leyenda de Aang - S01E05', AANG, 5)).toBe('Capítulo 5');
  });

  it.each([
    // [provider name, series, episode, expected]
    ['Breaking Bad S05E14 Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['breaking bad - s5e14 - Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['Breaking Bad - S05 E14 - Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['Breaking Bad 5x14 Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['S01E02 - El Avatar ha vuelto', AANG, 2, 'El Avatar ha vuelto'],
    ['1x02 | El Avatar ha vuelto', AANG, 2, 'El Avatar ha vuelto'],
    ['El Avatar ha vuelto - S01E02 - Avatar: La leyenda de Aang', AANG, 2, 'El Avatar ha vuelto'],
    ['AVATAR: LA LEYENDA DE AANG — S01E03 — El templo del aire del sur', AANG, 3, 'El templo del aire del sur'],
    ['Pokemon - S01E01 - ¡Pokémon, te elijo a ti!', 'Pokémon', 1, '¡Pokémon, te elijo a ti!'],
    ['Pokémon: S01E01: ¿Quién es ese Pokémon?', 'POKEMON', 1, '¿Quién es ese Pokémon?'],
    ['Dark (2017) - S01E01 - Secretos', 'Dark (2017)', 1, 'Secretos'],
    ['Dark - S01E01 - Secretos', 'Dark (2017)', 1, 'Secretos'],
    ['Lost - S01E01 - Parte 1 -  - Piloto', 'Lost', 1, 'Parte 1 - Piloto'],
    ['  Severance S01E07  ', 'Severance', 7, 'Capítulo 7'],
    ['Severance', 'Severance', 3, 'Capítulo 3'],
    ['Severance. S01E04.', 'Severance', 4, 'Capítulo 4'],
  ])('%s (%s) -> %s', (name, series, episode, expected) => {
    expect(cleanEpisodeTitle(name, series, episode)).toBe(expected);
  });

  it.each([
    // Real provider formats: tags and language prefixes around the series name.
    ['The Flash (2014) S01E01 Pilot', 'The Flash', 1, 'Pilot'],
    ['The Flash [2014] (US) S01E01 Pilot', 'The Flash', 1, 'Pilot'],
    ['ES - Breaking Bad S05E14', 'Breaking Bad', 14, 'Capítulo 14'],
    ['LAT | Breaking Bad S05E14 Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['EN: Breaking Bad - S05E14 - Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['ES - S05E14 - Ozymandias', 'Breaking Bad', 14, 'Ozymandias'],
    ['Breaking Bad S05E14 (Latino)', 'Breaking Bad', 14, 'Capítulo 14'],
    ['Breaking Bad - S05E14 - [Latino]', 'Breaking Bad', 14, 'Capítulo 14'],
    ['S05E14 - ES', 'Breaking Bad', 14, 'Capítulo 14'],
    ['The Office - S02E01 - The Dundies', 'The Office (US) (2005)', 1, 'The Dundies'],
    ['The Office (US) - S02E01 - The Dundies', 'The Office (US) (2005)', 1, 'The Dundies'],
  ])('%s (%s) -> %s', (name, series, episode, expected) => {
    expect(cleanEpisodeTitle(name, series, episode)).toBe(expected);
  });

  it('does not over-strip real titles', () => {
    expect(cleanEpisodeTitle('Dark matter', 'Dark', 1)).toBe('Dark matter');
    // A shorter form of the series name does not cut a second time into the title.
    expect(cleanEpisodeTitle('The Office (US) - S01E01 - The Office Party', 'The Office (US)', 1)).toBe(
      'The Office Party',
    );
    // A bracket that is part of the title, not glued to the series name, stays.
    expect(cleanEpisodeTitle('Lost - S01E01 - (Parte 1) El inicio', 'Lost', 1)).toBe('(Parte 1) El inicio');
    // An upper-case prefix that is part of the series name or the title stays.
    expect(cleanEpisodeTitle('CSI: Miami - S01E01 - Golpe de calor', 'CSI: Miami', 1)).toBe('Golpe de calor');
    expect(cleanEpisodeTitle('FBI: Most Wanted', 'Severance', 1)).toBe('FBI: Most Wanted');
    expect(cleanEpisodeTitle('Lost - S01E01 - FBI: El caso', 'Lost', 1)).toBe('FBI: El caso');
  });

  it('leaves a name without a recognized pattern as it comes, trimmed', () => {
    expect(cleanEpisodeTitle('  Pilot  ', 'Severance', 1)).toBe('Pilot');
    expect(cleanEpisodeTitle('Defiant Jazz', 'Severance', 7)).toBe('Defiant Jazz');
    expect(cleanEpisodeTitle('- Episodio especial -', 'Severance', 1)).toBe('- Episodio especial -');
    expect(cleanEpisodeTitle('Y ahora qué...', 'Severance', 1)).toBe('Y ahora qué...');
  });

  it('does not cut the series name out of a longer word', () => {
    expect(cleanEpisodeTitle('Lostland - S01E01', 'Lost', 1)).toBe('Lostland');
    expect(cleanEpisodeTitle('Dark matter', 'Dark', 1)).toBe('Dark matter');
  });

  it('keeps the series name in the middle of the title', () => {
    expect(cleanEpisodeTitle('S01E01 - El regreso de Dark a casa', 'Dark', 1)).toBe('El regreso de Dark a casa');
  });

  it('does not take numbers in the title for a code', () => {
    expect(cleanEpisodeTitle('Lost - S01E04 - 4x4 en la jungla', 'Lost', 4)).toBe('4x4 en la jungla');
    expect(cleanEpisodeTitle('Los 4x4', 'Severance', 1)).toBe('Los 4x4');
    expect(cleanEpisodeTitle('Mission S01E01X', 'Severance', 1)).toBe('Mission S01E01X');
  });

  it('returns "Capítulo N" for an empty name', () => {
    expect(cleanEpisodeTitle('', 'Severance', 2)).toBe('Capítulo 2');
    expect(cleanEpisodeTitle('   ', 'Severance', 9)).toBe('Capítulo 9');
  });

  it('ignores an empty series name', () => {
    expect(cleanEpisodeTitle('S01E01 - Piloto', '', 1)).toBe('Piloto');
    expect(cleanEpisodeTitle('Piloto', '  ', 1)).toBe('Piloto');
  });
});
