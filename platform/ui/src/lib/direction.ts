export type Direction = 'ltr' | 'rtl';

/** Use the language and its script, including explicit script subtags such as az-Arab. */
export function directionFor(locale: string): Direction {
  const language = new Intl.Locale(locale) as Intl.Locale & {
    getTextInfo?: () => { direction: Direction };
    textInfo?: { direction: Direction };
  };
  return (
    language.getTextInfo?.().direction ??
    language.textInfo?.direction ??
    (/^(Arab|Hebr|Thaa|Nkoo|Adlm|Syrc|Rohg)$/.test(language.maximize().script ?? '')
      ? 'rtl'
      : 'ltr')
  );
}
