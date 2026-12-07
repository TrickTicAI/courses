import * as React from 'react';
import { brandCss, isBrandColor } from './brand';

/**
 * Applies the installation's brand colour. Render it in the root layout's
 * <head> (a server component is fine); `scope` limits it to part of a page,
 * as the gallery does to show several brands side by side.
 */
export function BrandStyle({ color, scope }: { color: string; scope?: string }) {
  if (!isBrandColor(color)) return null;
  return <style data-brand={color} dangerouslySetInnerHTML={{ __html: brandCss(color, scope) }} />;
}
