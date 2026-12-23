'use client';

import { Action, ErrorText } from '@/components/kit';
import { useSubmit } from '@/components/panel/use-submit';
import { reportPayment } from './actions';

/** Avisa que ya le pagó al negocio. */
export function ReportPayment({
  link,
  variant = 'primary',
}: {
  link: string;
  variant?: 'primary' | 'secondary';
}) {
  const { pending, error, submit } = useSubmit();
  return (
    <div className="flex flex-col gap-2.5">
      <ErrorText>{error}</ErrorText>
      <Action
        variant={variant}
        disabled={pending}
        onClick={() =>
          submit(
            () => reportPayment(link),
            () => {},
          )
        }
      >
        {pending ? 'Avisando…' : 'Ya pagué'}
      </Action>
    </div>
  );
}
