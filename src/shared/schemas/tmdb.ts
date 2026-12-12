import { z } from 'zod';

export const TmdbKeyInputSchema = z.object({
  key: z.string().min(10).max(64).regex(/^[a-f0-9]+$/i, 'Must be a valid TMDB API key'),
});

export type TmdbKeyInputParsed = z.infer<typeof TmdbKeyInputSchema>;

export const TmdbDetailsInputSchema = z.object({
  type: z.enum(['movie', 'series']),
  id: z.number().int().positive(),
});

export type TmdbDetailsInputParsed = z.infer<typeof TmdbDetailsInputSchema>;

export const TmdbSeasonInputSchema = z.object({
  seriesId: z.number().int().positive(),
  season: z.number().int().min(0).max(200),
});

export type TmdbSeasonInputParsed = z.infer<typeof TmdbSeasonInputSchema>;

export const TmdbPersonTitlesInputSchema = z.object({
  personId: z.number().int().positive(),
});

export type TmdbPersonTitlesInputParsed = z.infer<typeof TmdbPersonTitlesInputSchema>;
