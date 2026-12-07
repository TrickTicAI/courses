'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

/** A failed call to the courses API: the stable error code and the request ID to quote. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
  ) {
    super(code);
  }
}

/** Same-origin JSON call with the session cookie. Throws ApiError on any failure. */
export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: { code?: string; requestId?: string } } | null;
    throw new ApiError(
      response.status,
      data?.error?.code ?? 'internal_error',
      data?.error?.requestId ?? response.headers.get('x-request-id') ?? undefined,
    );
  }
  return (await response.json()) as T;
}

const KNOWN = new Set([
  'network',
  'invalid_input',
  'invalid_request',
  'missing_default_translation',
  'duplicate_node',
  'video_ids_differ',
  'invalid_asset',
  'invalid_file',
  'unknown_video',
  'unknown_question',
  'lesson_mismatch',
  'invalid_range',
  'unauthenticated',
  'forbidden',
  'access_required',
  'not_found',
  'stale_revision',
  'stale_version',
  'catalogue_changed',
  'node_conflict',
  'reference_conflict',
  'order_history',
  'certificate_history',
  'completion_requirements',
  'attempt_limit',
  'payload_too_large',
  'file_too_large',
  'schema_unavailable',
]);

/** Words for an API failure in the page's language; unknown codes quote the request ID. */
export function useErrorText() {
  const t = useTranslations('courses.errors');
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && KNOWN.has(error.code)) return t(error.code);
      const id = error instanceof ApiError ? error.requestId : undefined;
      return id ? t('unknownWithId', { id }) : t('unknown');
    },
    [t],
  );
}

/** Reads a file as base64 without the data-URL prefix, as the media endpoint expects. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.readAsDataURL(file);
  });
}

export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'] as const;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_UPLOAD = 4 * 1024 * 1024;

export type Uploaded = { id: string; url: string; name: string; mimeType: string };

export function uploadMedia(courseId: string, file: File, data: string) {
  return call<Uploaded>('POST', '/api/admin/courses/media', {
    courseId,
    name: file.name.replace(/[\\/\u0000-\u001f\u007f]/g, '_').slice(0, 160) || 'file',
    mimeType: file.type,
    data,
  });
}

export { newId } from '../../../../platform/http/browser-id';
