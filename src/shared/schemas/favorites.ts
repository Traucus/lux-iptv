import { z } from 'zod';

export const FavoriteKeySchema = z.object({
  contentType: z.enum(['live', 'movie', 'series']),
  name: z.string().min(1).max(500),
});

export type FavoriteKeyParsed = z.infer<typeof FavoriteKeySchema>;
