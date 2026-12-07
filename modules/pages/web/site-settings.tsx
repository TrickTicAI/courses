'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Button,
  Field,
  FieldGrid,
  FieldInline,
  FieldLabel,
  InfoTip,
  PageColumns,
  Panel,
  Stage,
  Switch,
  Textarea,
  art,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import { type SiteLinks } from '../model';
// The live preview loads after the editor: it is not part of the page's first script.

const serialize = (links: SiteLinks['header']) => links.map((l) => l.label + ' | ' + l.href).join('\n');
function parseLinks(value: string) {
  return value
    .split('\n')
    .filter((s) => s.trim())
    .map((s) => {
      const separator = s.indexOf('|');
      return { label: separator < 0 ? '' : s.slice(0, separator).trim(), href: s.slice(separator + 1).trim() };
    });
}

/** The site's own links (header and footer) and whether search engines may list it, with the header and footer as they will look. */
/** The site's header and footer links and search visibility, loaded only on its own tab. */
export function SiteSettings({ locale, initial, hidden, school }: { locale: string; initial?: SiteLinks; hidden: boolean; school: string }) {
  const t = useTranslations('pages');
  const [header, setHeader] = useState(serialize(initial?.header ?? [])),
    [footer, setFooter] = useState(serialize(initial?.footer ?? []));
  const [hide, setHide] = useState(hidden),
    [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const result = await call(
        api(origin()).api.admin.pages.links.$put({ json: { locale, hidden: hide, links: { header: parseLinks(header), footer: parseLinks(footer) } } }),
      );
      if (result.ok) toast.success(t('linksSaved'));
      else toast.error(t('invalid'));
    } finally {
      setBusy(false);
    }
  }
  const chips = (value: string) => {
    const links = parseLinks(value).filter((l) => l.label);
    return links.length ? (
      links.map((l, i) => (
        <span key={i} className="truncate text-sm text-fg-2">
          {l.label}
        </span>
      ))
    ) : (
      <span className="text-sm text-fg-3 italic">{t('defaults')}</span>
    );
  };
  return (
    <PageColumns
      wide
      asideLabel={t('linksPreview')}
      aside={
        <Stage label={t('linksPreview')} className="w-full max-sm:hidden">
          <div aria-hidden className="flex w-full flex-col overflow-clip rounded-lg bg-canvas shadow-card ring-1 ring-line select-none">
            <div className="flex items-center gap-4 border-b border-line bg-surface px-4 py-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-semibold text-on-brand">{school.slice(0, 1).toUpperCase()}</span>
              <span className="shrink-0 text-sm font-semibold text-fg">{school}</span>
              <span className="flex min-w-0 flex-1 flex-wrap justify-end gap-x-4 gap-y-1">{chips(header)}</span>
            </div>
            <div className="flex flex-col gap-2 px-4 py-8">
              <span className="h-3 w-2/3 rounded-full bg-surface-3" />
              <span className="h-3 w-1/2 rounded-full bg-surface-3" />
              <span className="h-3 w-3/5 rounded-full bg-surface-3" />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line bg-surface px-4 py-3">{chips(footer)}</div>
          </div>
          {hide ? <Alert tone="warning" title={t('hiddenNote')} className="w-full" /> : null}
        </Stage>
      }
    >
      <Panel
        art={art.globe}
        title={t('settings')}
        info={t('linksHint')}
        footer={
          <Button disabled={busy} variant="primary" onClick={save}>
            {t('saveLinks')}
          </Button>
        }
      >
        <FieldGrid>
          <Field>
            <FieldLabel>{t('header')}</FieldLabel>
            <Textarea rows={6} dir="ltr" className="text-start rtl:text-end" placeholder={'Courses | /courses\nAbout | /p/about'} value={header} onChange={(e) => setHeader(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel>{t('footer')}</FieldLabel>
            <Textarea rows={6} dir="ltr" className="text-start rtl:text-end" placeholder={'Terms | /terms\nPrivacy | /privacy'} value={footer} onChange={(e) => setFooter(e.target.value)} />
          </Field>
        </FieldGrid>
        <FieldInline className="items-center justify-between gap-4 rounded-lg bg-surface-2 px-4 py-3">
          <span className="flex items-center gap-1">
            <FieldLabel className="font-medium">{t('hide')}</FieldLabel>
            <InfoTip about={t('hide')}>{t('hideInfo')}</InfoTip>
          </span>
          <Switch checked={hide} onCheckedChange={setHide} />
        </FieldInline>
      </Panel>
    </PageColumns>
  );
}
