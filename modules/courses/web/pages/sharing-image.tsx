import { ImageResponse } from 'next/og';
import font from '../../../../platform/pdf/font.json';
import { found, pageLocale, school } from '../lib/server';
import { publishedCourse } from '../lib/data';
import { getSetting } from '../../../../platform/settings';
import { SharingCard, deriveBrand } from '@platform/ui';
export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const [{ syllabus }, { name }, color] = await Promise.all([
    found(() => publishedCourse(slug, locale)),
    school(),
    getSetting('site.brandColor'),
  ]);
  return new ImageResponse(
    (
      <SharingCard
        school={name}
        title={syllabus.title}
        description={syllabus.description}
        color={deriveBrand(color, 'light').brand}
      />
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: 'School', data: Buffer.from(font, 'base64'), weight: 400 }],
    },
  );
}
