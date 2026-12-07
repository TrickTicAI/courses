'use client';

import * as React from 'react';
import { BrandStyle } from '@platform/ui';

const BRAND_KEY = 'gallery-brand';

/**
 * Reads ?brand=<hex> (or the last brand picked on the gallery's index) and
 * applies it to the whole page, proving the run-time restyle.
 */
export function useGalleryBrand(): [string | null, (hex: string | null) => void] {
  const [brand, setBrand] = React.useState<string | null>(null);
  React.useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('brand');
    setBrand(fromUrl ? `#${fromUrl.replace(/^#/, '')}` : window.localStorage.getItem(BRAND_KEY));
  }, []);
  const update = React.useCallback((hex: string | null) => {
    setBrand(hex);
    if (hex) window.localStorage.setItem(BRAND_KEY, hex);
    else window.localStorage.removeItem(BRAND_KEY);
  }, []);
  return [brand, update];
}

export const BrandContext = React.createContext<[string | null, (hex: string | null) => void]>([null, () => {}]);

export function GalleryBrand({ children }: { children: React.ReactNode }) {
  const state = useGalleryBrand();
  return (
    <BrandContext.Provider value={state}>
      {state[0] ? <BrandStyle color={state[0]} /> : null}
      {children}
    </BrandContext.Provider>
  );
}

/** Sets data-theme and data-direction from the address before first paint. */
export const bootScript = `(function(){try{var q=new URLSearchParams(location.search);var t=q.get('theme')||localStorage.getItem('gallery-theme')||'system';document.documentElement.setAttribute('data-theme',t);var p=location.pathname.split('/');var i=p.indexOf('directions');var d=i>0?p[i+1]:null;if(d)document.documentElement.setAttribute('data-direction',d);}catch(e){}})();`;
