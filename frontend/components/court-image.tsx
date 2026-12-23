import type { ComponentProps } from 'react';
import { courtKind } from '@/lib/courts';
import { cn } from '@/lib/utils';

/** Cancha pequeña de una línea, para acompañar un texto. */
export function CourtIcon(props: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 5h18v14H3zM12 5v14M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0M3 9h3v6H3M21 9h-3v6h3" />
    </svg>
  );
}

/**
 * Foto de la cancha o, si no tiene, su dibujo completo visto desde arriba.
 */
export function CourtImage({
  kind,
  photo,
  alt = '',
  className,
}: {
  kind: string | null;
  photo?: string | null;
  alt?: string;
  className?: string;
}) {
  const { color, lines } = courtKind(kind);
  return (
    <span className={cn('relative block overflow-hidden', className)} style={{ background: color }}>
      {photo ? (
        // La foto ya se guarda reducida; pasarla por el optimizador no aporta.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={alt} className="absolute inset-0 size-full object-cover" />
      ) : (
        <svg viewBox="0 0 120 80" aria-hidden="true" className="absolute inset-0 size-full">
          <path d={lines} fill="none" stroke="#fff" strokeWidth="1.6" />
        </svg>
      )}
    </span>
  );
}

export function photoUrl(court: { id: string; photoUpdatedAt: string | null }): string | null {
  return court.photoUpdatedAt
    ? `/api/fotos/${court.id}?v=${Date.parse(court.photoUpdatedAt)}`
    : null;
}

/** Hasta tres fotos del negocio lado a lado. Sin fotos, un solo dibujo. */
export function CourtStrip({
  courts,
  className,
}: {
  courts: { id: string; name: string; kind: string | null; photo?: string | null }[];
  className?: string;
}) {
  const withPhoto = courts.filter(({ photo }) => photo).slice(0, 3);
  const shown = withPhoto.length > 0 ? withPhoto : courts.slice(0, 1);
  return (
    <div className={cn('flex gap-1 overflow-hidden', className)}>
      {shown.map(({ id, name, kind, photo }) => (
        <CourtImage key={id} kind={kind} photo={photo} alt={name} className="flex-1" />
      ))}
    </div>
  );
}
