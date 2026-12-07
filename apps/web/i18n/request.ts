import { getRequestConfig } from 'next-intl/server';
import { messages } from '@/platform/i18n/messages.gen';
import { isLocale } from '@/platform/i18n/locales';
export default getRequestConfig(async ({requestLocale})=>{
  const value=await requestLocale;
  const locale=isLocale(value)?value:'en';
  return {locale,messages:messages[locale]};
});
