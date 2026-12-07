import { hc } from 'hono/client';
import type { Api } from './app';
export const api = (origin: string) => hc<Api>(origin);
