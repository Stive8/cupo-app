import Link from 'next/link';

const INFO_LINKS = [
  { href: '/para-negocios', label: 'Trae tu negocio' },
  { href: '/ayuda', label: 'Ayuda' },
  { href: '/contacto', label: 'Contacto' },
  { href: '/quienes-somos', label: 'Quiénes somos' },
  { href: '/cancelaciones', label: 'Cancelaciones' },
  { href: '/terminos', label: 'Términos' },
  { href: '/privacidad', label: 'Privacidad' },
];

export function InfoLinks() {
  return (
    <nav aria-label="Información" className="flex flex-wrap gap-x-5">
      {INFO_LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className="inline-flex min-h-11 items-center rounded-sm text-[15px] text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
