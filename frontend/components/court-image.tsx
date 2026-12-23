import { courtKind } from '@/lib/courts';
import { cn } from '@/lib/utils';

/** Foto de la cancha o, si no tiene, su dibujo visto desde arriba. */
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
        <svg
          viewBox="0 0 120 80"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="absolute inset-0 size-full"
        >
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
