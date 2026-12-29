// Bausteine, die jedes Schema der Inhalte benutzt.
import { z } from 'zod';

export const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'nur a-z, 0-9 und Bindestriche');
export const text = z.string().trim().min(1);
