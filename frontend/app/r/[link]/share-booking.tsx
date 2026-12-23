'use client';

import { useEffect, useRef, useState } from 'react';
import { Action, actionClass, ErrorText } from '@/components/kit';
import { Sheet } from '@/components/sheet';

const FILE_NAME = 'reserva.png';

const loadImage = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Imagen: ${response.status}`);
  return new File([await response.blob()], FILE_NAME, { type: 'image/png' });
};

/**
 * En el celular abre el menú de compartir con el mensaje y la imagen. Donde ese
 * menú no existe o no recibe imágenes, y en computador, ofrece los dos por aparte.
 */
export function ShareBooking({ text, image }: { text: string; image: string }) {
  // Se pide al entrar: el menú solo abre justo después del toque, sin esperar descargas.
  const file = useRef<File | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    file.current = null;
    loadImage(image).then(
      (loaded) => {
        if (current) file.current = loaded;
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [image]);

  async function share() {
    const data = file.current && { text, files: [file.current] };
    const isPhone = matchMedia('(pointer: coarse)').matches;
    if (!data || !isPhone || !navigator.canShare?.(data)) return setOpen(true);
    try {
      await navigator.share(data);
    } catch (error) {
      // Cerrar el menú sin compartir no es una falla.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setOpen(true);
    }
  }

  return (
    <>
      <Action onClick={share}>Compartir la reserva</Action>
      {open && <ShareSheet text={text} image={image} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareSheet({
  text,
  image,
  onClose,
}: {
  text: string;
  image: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  async function copyImage() {
    setError('');
    try {
      // La promesa va adentro porque Safari exige copiar en el mismo toque.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': loadImage(image) })]);
      setCopied(true);
    } catch {
      setError('No se pudo copiar la imagen. Descárgala y adjúntala en el chat.');
    }
  }

  return (
    <Sheet
      title="Compartir la reserva"
      description="Copia la imagen, abre WhatsApp y pégala junto al mensaje."
      onClose={onClose}
    >
      {/* Se genera para esta reserva; pasarla por el optimizador no aporta. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image}
        alt={text}
        width={1080}
        height={1350}
        className="mx-auto h-auto max-h-[38dvh] w-auto rounded-tarjeta border"
      />
      <ErrorText>{error}</ErrorText>
      <div className="grid grid-cols-2 gap-2.5">
        <Action variant="secondary" className="px-2" onClick={copyImage}>
          {copied ? 'Imagen copiada' : 'Copiar imagen'}
        </Action>
        <a href={image} download={FILE_NAME} className={actionClass('secondary', 'px-2')}>
          Descargar
        </a>
      </div>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noreferrer"
        className={actionClass('primary')}
      >
        Abrir WhatsApp con el mensaje
      </a>
    </Sheet>
  );
}
