import { cn } from '@platform/ui';

/** A whole email address: it may wrap after its @ on a narrow screen, never be cut. */
export function EmailText({ value, className }: { value: string; className?: string }) {
  const parts = value.split(/(?<=@)/);
  return (
    <span dir="ltr" className={cn('wrap-break-word', className)}>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 ? <wbr /> : null}
        </span>
      ))}
    </span>
  );
}
