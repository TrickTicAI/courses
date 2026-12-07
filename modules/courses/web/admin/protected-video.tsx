'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Badge,
  Button,
  Field,
  FieldLabel,
  Input,
  Ltr,
  Progress,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  toast,
} from '@platform/ui';
import { call } from '../lib/client';
type Source = 'link' | 'local' | 'bunny' | 'mux' | 'cloudflare';
type Asset = {
  id: string;
  provider: Source;
  name: string;
  status: 'uploading' | 'queued' | 'converting' | 'ready' | 'failed';
  size: number;
  offset: number;
  progress: number;
  captions: Record<string, string>;
};
export function ProtectedEditor({
  lessonId,
  src,
  locale,
  change,
  remove,
  children,
}: {
  lessonId: string;
  src: string;
  locale: string;
  change: (src: string) => void;
  remove: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('video');
  const id = src.startsWith('/api/video/') ? src.split('/').pop() : undefined;
  const [mode, setMode] = useState<Source>(id ? 'local' : 'link');
  const [row, setRow] = useState<Asset>();
  const [remote, setRemote] = useState('');
  const [lang, setLang] = useState(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (!id) {
      setRow(undefined);
      return;
    }
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await call<Asset>('GET', '/api/admin/video/' + id);
        if (closed) return;
        setRow(next);
        setMode(next.provider);
        if (next.status !== 'ready' && next.status !== 'failed')
          timer = setTimeout(() => void poll(), 1200);
      } catch {
        if (!closed) setError(true);
      }
    }
    void poll();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [id, refresh]);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError(false);
    try {
      await fn();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      reload((v) => v + 1);
    }
  }
  async function upload(file: File) {
    if (!file.size || file.size > 4 * 1024 ** 3) throw Error('size');
    const resume = row?.status === 'uploading' && row.name === file.name && row.size === file.size;
    const record = resume
      ? await call<Asset>('GET', '/api/admin/video/' + row.id)
      : await call<{ id: string; offset?: number }>('POST', '/api/admin/video/uploads', {
          lessonId,
          name: file.name,
          size: file.size,
        });
    change('/api/video/' + record.id);
    let offset = record.offset ?? 0;
    while (offset < file.size) {
      const r = await fetch('/api/admin/video/' + record.id, {
        method: 'PATCH',
        headers: { 'upload-offset': String(offset) },
        body: file.slice(offset, offset + 1024 * 1024),
      });
      if (!r.ok) throw Error('upload');
      offset = (await r.json()).offset;
    }
  }
  const options: Source[] = ['link', 'local', 'bunny', 'mux', 'cloudflare'];
  return (
    <div className="grid gap-3">
      <Field>
        <FieldLabel>{t('source')}</FieldLabel>
        <Select
          value={mode}
          items={options.map((value) => ({ value, label: t(value) }))}
          onValueChange={(v) => v && setMode(v as Source)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((v) => (
              <SelectItem key={v} value={v}>
                {t(v)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {mode === 'link' ? (
        children
      ) : mode === 'local' ? (
        <Field>
          <FieldLabel>{row ? t('replace') : t('upload')}</FieldLabel>
          <Input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void act(() => upload(file));
              e.target.value = '';
            }}
          />
          <p className="text-sm text-fg-3">{t('limits')}</p>
        </Field>
      ) : (
        <Field>
          <FieldLabel>{t('identifier')}</FieldLabel>
          <div className="flex flex-wrap gap-2">
            <Input dir="ltr" value={remote} onChange={(e) => setRemote(e.target.value)} />
            <Button
              disabled={busy || !remote}
              onClick={() =>
                void act(async () => {
                  const r = await call<{ id: string }>('POST', '/api/admin/video/imports', {
                    lessonId,
                    provider: mode,
                    id: remote,
                  });
                  change('/api/video/' + r.id);
                })
              }
            >
              {t('import')}
            </Button>
          </div>
        </Field>
      )}
      {row && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Ltr>{row.name}</Ltr>
            <Badge>{t(row.status)}</Badge>
          </div>
          {['converting', 'queued', 'uploading'].includes(row.status) && (
            <Progress
              label={t(row.status)}
              showValue
              value={
                row.status === 'uploading'
                  ? Math.floor((100 * row.offset) / row.size)
                  : row.progress
              }
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel>{t('captionLanguage')}</FieldLabel>
              <Input dir="ltr" value={lang} onChange={(e) => setLang(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>{t('captions')}</FieldLabel>
              <Input
                type="file"
                accept=".vtt,text/vtt"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    void act(async () => {
                      const r = await fetch(
                        '/api/admin/video/' + id + '/captions/' + encodeURIComponent(lang),
                        { method: 'PUT', body: f },
                      );
                      if (!r.ok) throw Error('caption');
                      toast.success(t('saved'));
                    });
                  e.target.value = '';
                }}
              />
            </Field>
          </div>
          {Object.keys(row.captions).length > 0 && <p>{Object.keys(row.captions).join(', ')}</p>}
          <Button variant="danger-ghost" disabled={busy} onClick={remove}>
            {t('delete')}
          </Button>
        </>
      )}
      {error && <Alert tone="warning" title={t('editFailed')} />}
    </div>
  );
}
