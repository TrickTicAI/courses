import type * as React from 'react';
import { Field, FieldLabel } from './field';
import { Textarea } from './input';

/** The paragraph block used in the lesson editor and the public page builder. */
export function BlockCopyEditor({
  label,
  value,
  onChange,
  onPaste,
  language,
  direction,
  appearance,
  placeholder,
}: {
  appearance?: 'bare';
  placeholder?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onPaste?: React.ClipboardEventHandler<HTMLTextAreaElement>;
  language: string;
  direction: 'rtl' | 'ltr';
}) {
  return (
    <Field>
      <FieldLabel className="sr-only">{label}</FieldLabel>
      <Textarea
        appearance={appearance}
        placeholder={placeholder}
        rows={appearance === 'bare' ? 1 : 3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPaste={onPaste}
        maxLength={16000}
        lang={language}
        dir={direction}
      />
    </Field>
  );
}
