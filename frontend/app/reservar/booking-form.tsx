'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { sendCode } from '@/app/entrar/actions';
import { CodeForm } from '@/components/booking/code-form';
import { EmailField } from '@/components/booking/email-field';
import { PhoneField } from '@/components/booking/phone-field';
import { Action, ErrorText, Note, TextField } from '@/components/kit';
import { AcceptTerms } from '@/components/nav/accept-terms';
import { useSubmit } from '@/components/panel/use-submit';
import type { Channels } from '@/lib/channels';
import {
  EMAIL_PROBLEM,
  formatCents,
  formatPhone,
  isEmail,
  isPhone,
  PHONE_PROBLEM,
} from '@/lib/format';
import { visitSource } from '@/lib/visit';
import { createBooking, type NewBooking } from './actions';

/** Nombre, celular y correo. Con anticipo sigue al pago; sin él, confirma con un código. */
export function BookingForm({
  businessId,
  choice,
  depositCents,
  totalCents,
  policy,
  known,
  channels,
  isDirect,
  isTrial,
  children,
}: {
  businessId: string;
  choice: Pick<NewBooking, 'serviceIds' | 'staffMemberId' | 'startTime' | 'turns'>;
  /** Cero si el negocio no pide anticipo. */
  depositCents: number;
  totalCents: number;
  policy: string;
  /** Los datos de su última reserva, si entró con un código. */
  known: { name: string; phone: string; email: string };
  channels: Channels;
  /** El anticipo se le paga al negocio, sin pasar por la app. */
  isDirect: boolean;
  /** Reservanza está en pruebas: el pago por la app es un ensayo. */
  isTrial: boolean;
  /** Lo que se está reservando, encima de los datos. */
  children: ReactNode;
}) {
  const [name, setName] = useState(known.name);
  const [phone, setPhone] = useState(formatPhone(known.phone));
  const [email, setEmail] = useState(known.email);
  const byEmail = channels.codes === 'email';
  /** A dónde va el código. */
  const contact = byEmail ? email.trim() : phone;
  const [sent, setSent] = useState<{
    key: number;
    to: string;
    testCode: string | null;
  } | null>(null);
  const [writingCode, setWritingCode] = useState(false);
  const { pending, error, setError, submit } = useSubmit();

  function book(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe tu nombre');
    if (!isPhone(phone)) return setError(PHONE_PROBLEM);
    if (byEmail && !isEmail(email)) return setError(EMAIL_PROBLEM);
    if (depositCents === 0) {
      // Si solo se devolvió a mirar, el código que ya tiene sirve.
      return sent?.to === contact ? setWritingCode(true) : send();
    }
    create();
  }

  const send = () =>
    submit(
      () => sendCode(channels.codes, contact),
      ({ testCode }) => {
        setSent((last) => ({ key: (last?.key ?? 0) + 1, to: contact, testCode }));
        setWritingCode(true);
      },
    );

  const create = (code?: string) =>
    submit(
      () =>
        createBooking({
          ...choice,
          totalCents,
          customerName: name,
          customerPhone: phone,
          customerEmail: byEmail ? email.trim() : undefined,
          code,
          source: visitSource(businessId),
        }),
      () => {},
    );

  if (sent && writingCode && depositCents === 0) {
    return (
      <CodeForm
        key={sent.key}
        title={byEmail ? 'Confirma tu correo' : 'Confirma tu celular'}
        channel={channels.codes}
        to={contact}
        testCode={sent.testCode}
        action="Confirmar reserva"
        pending={pending}
        error={error}
        onSubmit={create}
        onResend={send}
        onChangeContact={() => {
          setError('');
          setWritingCode(false);
        }}
      >
        <p>Como no pagas anticipo, así el negocio sabe que eres tú.</p>
      </CodeForm>
    );
  }

  return (
    <>
      {children}
      <form onSubmit={book} className="flex flex-col gap-5" noValidate>
        <TextField
          label="Tu nombre"
          name="name"
          autoComplete="name"
          maxLength={120}
          value={name}
          onChange={({ target }) => setName(target.value)}
        />
        <div>
          <PhoneField value={phone} onChange={setPhone} />
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            {channels.whatsapp
              ? 'Ahí te llega la confirmación por WhatsApp.'
              : byEmail
                ? 'Para que el negocio te pueda escribir.'
                : 'Con este número vuelves a encontrar tu reserva.'}
            {!byEmail && ' No necesitas contraseña.'}
          </p>
        </div>
        {byEmail && (
          <div>
            <EmailField value={email} onChange={setEmail} />
            <p className="mt-1.5 text-[15px] text-muted-foreground">
              {depositCents === 0
                ? 'Te enviamos un código para confirmar.'
                : channels.email && 'Ahí te llega la confirmación.'}{' '}
              Con él vuelves a encontrar tu reserva, sin contraseña.
            </p>
          </div>
        )}
        <div className="flex flex-col gap-1.5 border-t pt-4">
          <p className="flex justify-between font-bold">
            <span>Pagas ahora</span>
            <span>{depositCents > 0 ? formatCents(depositCents) : 'Nada'}</span>
          </p>
          {totalCents > depositCents && (
            <p className="flex justify-between">
              <span>Pagas al llegar</span>
              <span>{formatCents(totalCents - depositCents)}</span>
            </p>
          )}
          <p className="mt-1.5 text-[15px] text-muted-foreground">{policy}</p>
        </div>
        {isDirect && depositCents > 0 && (
          <Note>
            El anticipo se lo pagas directo al negocio, por Nequi o Bre-B, y le mandas el
            comprobante. En cuanto confirme tu pago,{' '}
            {channels.whatsapp || (byEmail && channels.email)
              ? `te avisamos por ${channels.whatsapp ? 'WhatsApp' : 'correo'} que tu reserva quedó aprobada.`
              : 'tu reserva queda aprobada.'}
          </Note>
        )}
        {isTrial && !isDirect && depositCents > 0 && (
          <Note>Reservanza está en pruebas: el pago es un ensayo y no se te cobra nada.</Note>
        )}
        <AcceptTerms when="Al reservar" />
        <ErrorText>{error}</ErrorText>
        <Action type="submit" disabled={pending}>
          {depositCents === 0
            ? pending
              ? 'Enviando el código…'
              : 'Reservar'
            : pending
              ? 'Apartando tu hora…'
              : isDirect
                ? 'Apartar y ver a dónde pagar'
                : `Pagar ${formatCents(depositCents)} y reservar`}
        </Action>
      </form>
    </>
  );
}
