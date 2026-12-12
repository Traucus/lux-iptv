import { describe, it, expect } from 'vitest';
import {
  channelBaseName,
  QUALITY_ORDER,
  qualityFromName,
  searchKey,
  yearFromName,
} from '../../../src/shared/catalog-naming';

const NOW = new Date('2026-12-11T12:00:00Z');

describe('qualityFromName', () => {
  it.each([
    ['AR | AMERICA TV *FHD | op2', 'FHD'],
    ['AR | AMERICA TV *HD', 'HD'],
    ['AR | AMERICA TV *HQ', 'HQ'],
    ['AR | AMERICA TV *LQ', 'LQ'],
    ['Ad Astra (2019) 4K', '4K'],
    ['Dune UHD', '4K'],
    ['Matrix 1080p', 'FHD'],
    ['Matrix Full HD', 'FHD'],
    ['Matrix [720p]', 'HD'],
    ['Canal SD', 'SD'],
  ])('%s -> %s', (name, quality) => {
    expect(qualityFromName(name)).toBe(quality);
  });

  it.each(['HDTV Channel', 'Shadow', 'Ad Astra', 'Thor 4Kids'])('%s has no quality', (name) => {
    expect(qualityFromName(name)).toBeNull();
  });

  it('orders qualities best first', () => {
    expect(QUALITY_ORDER).toEqual(['4K', 'FHD', 'HD', 'HQ', 'SD', 'LQ']);
  });
});

describe('yearFromName', () => {
  it.each([
    ['Ad Astra (2019) 4K', 2019],
    ['Dune 2021', 2021],
    ['Dune - 2021', 2021],
    ['El Padrino (1972)', 1972],
    ['Avatar (2027)', 2027],
  ])('%s -> %s', (name, year) => {
    expect(yearFromName(name, NOW)).toBe(year);
  });

  it.each([
    '2012',
    '2012 - 2009',
    '007 - Spectre',
    'Blade Runner 2049',
    'Movie (1850)',
    '1917',
    'Sr.',
  ])('%s has no year', (name) => {
    expect(yearFromName(name, NOW)).toBeNull();
  });
});

describe('searchKey', () => {
  it('is lower-case and accent-free', () => {
    expect(searchKey('Pokémon: El Niño ÑANDÚ')).toBe('pokemon: el nino nandu');
    expect(searchKey('MATRIX')).toBe('matrix');
  });
});

describe('channelBaseName', () => {
  it.each([
    ['AR | AMERICA TV *FHD | op2', 'AR | AMERICA TV'],
    ['AR | AMERICA TV *FHD', 'AR | AMERICA TV'],
    ['AR | AMERICA TV *HD', 'AR | AMERICA TV'],
    ['AR | AMERICA TV *LQ op3', 'AR | AMERICA TV'],
    ['ESPN 2 HD', 'ESPN 2'],
    ['TELEFE [FHD]', 'TELEFE'],
    ['HDTV Channel', 'HDTV Channel'],
  ])('%s -> %s', (name, base) => {
    expect(channelBaseName(name)).toBe(base);
  });

  it('groups the four qualities of one channel', () => {
    const names = ['*FHD', '*HD', '*HQ', '*LQ'].map((q) => `AR | AMERICA TV ${q}`);
    expect(new Set(names.map(channelBaseName))).toEqual(new Set(['AR | AMERICA TV']));
  });
});
