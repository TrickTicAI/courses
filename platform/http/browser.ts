/**
 * Browser helpers for the typed client. A feature form awaits `call(client.x.$post(...))`
 * and gets either the parsed body or the API's stable error code and request ID.
 */
export type ApiFailure = { ok: false; status: number; code: string; requestId: string | null };
export type ApiResult<T> = { ok: true; status: number; data: T } | ApiFailure;

type JsonResponse = { ok: boolean; status: number; json(): Promise<unknown>; headers: Headers };

export async function call<R extends JsonResponse>(
  request: Promise<R>,
): Promise<ApiResult<R extends { json(): Promise<infer T> } ? Exclude<T, { error: unknown }> : never>> {
  let response: R;
  try {
    response = await request;
  } catch {
    return { ok: false, status: 0, code: 'network_error', requestId: null };
  }
  const body = (await response.json().catch(() => null)) as
    | { error?: { code?: unknown; requestId?: unknown } }
    | null;
  if (response.ok) return { ok: true, status: response.status, data: body as never };
  const code = typeof body?.error?.code === 'string' ? body.error.code : 'internal_error';
  const requestId =
    typeof body?.error?.requestId === 'string'
      ? body.error.requestId
      : response.headers.get('x-request-id');
  return { ok: false, status: response.status, code, requestId };
}

/** The browser's own origin for `api(origin())`. */
export const origin = () => window.location.origin;
