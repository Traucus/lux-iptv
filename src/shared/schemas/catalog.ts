import { z } from 'zod';
import { QUALITY_TAGS } from '../catalog-naming.js';

export const CatalogListInputSchema = z.object({
  type: z.enum(['live', 'movie', 'series']),
  limit: z.number().int().min(1).max(1000).optional().default(100),
  offset: z.number().int().min(0).optional().default(0),
  search: z.string().max(200).optional(),
  groupTitle: z.string().optional(),
  sort: z.enum(['recent', 'name', 'year']).optional().default('name'),
  year: z.number().int().min(1900).max(2100).optional(),
  quality: z.enum(QUALITY_TAGS).optional(),
  genreId: z.number().int().positive().optional(),
});

export type CatalogListInputParsed = z.infer<typeof CatalogListInputSchema>;

export const CatalogFacetsInputSchema = z.object({
  type: z.enum(['live', 'movie', 'series']),
  groupTitle: z.string().optional(),
});

export type CatalogFacetsInputParsed = z.infer<typeof CatalogFacetsInputSchema>;

export const CatalogRelatedInputSchema = z.object({
  type: z.enum(['movie', 'series']),
  id: z.number().int().positive(),
  limit: z.number().int().min(1).max(40).optional().default(20),
});

export type CatalogRelatedInputParsed = z.infer<typeof CatalogRelatedInputSchema>;

export const CatalogGetByIdInputSchema = z.object({
  type: z.enum(['live', 'movie', 'series', 'episode']),
  id: z.number().int().positive(),
});

export const CatalogGroupedInputSchema = z.object({
  type: z.enum(['live', 'movie', 'series']),
  limit: z.number().int().min(1).max(100).optional().default(20),
});

export type CatalogGetByIdInputParsed = z.infer<typeof CatalogGetByIdInputSchema>;
export type CatalogGroupedInputParsed = z.infer<typeof CatalogGroupedInputSchema>;
