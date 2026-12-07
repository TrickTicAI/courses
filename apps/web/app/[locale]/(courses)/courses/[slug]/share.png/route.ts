import image from '@/modules/courses/web/pages/sharing-image';
export function GET(_request:Request,context:{params:Promise<{locale:string;slug:string}>}) {
  return image(context);
}
