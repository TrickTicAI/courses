import { handle } from 'hono/vercel';
import { apiApp } from '@/platform/http/app';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = handle(apiApp);
export const POST = GET,
  PUT = GET,
  PATCH = GET,
  DELETE = GET,
  OPTIONS = GET;
