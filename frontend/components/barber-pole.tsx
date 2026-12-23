export const POLE_BACKGROUND = '#22344F';

// Ya vienen cortadas a la forma del poste (la primera asoma apenas y la última queda bajo la
// tapa): el generador de la imagen para compartir no sabe recortar ni meter un svg en otro.
const STRIPES = [
  'M22 40V29H27.5Z',
  ...Array.from({ length: 7 }, (_, i) => `M${21.5 + i * 11} 51l11-22h6l-11 22Z`),
];

/** Poste de barbería, en el mismo lienzo de 120 × 80 de las canchas. */
export function BarberPole() {
  return (
    // Un <g> y no un fragmento: el generador de la imagen para compartir no los entiende.
    <g>
      <rect x="21.5" y="29" width="77" height="22" fill="#fff" />
      {STRIPES.map((d, i) => (
        <path key={d} d={d} fill={i % 2 ? '#2F5FA8' : '#C23A2B'} />
      ))}
      <path d="M15 26h7v28h-7zM98 26h7v28h-7z" fill="#D9DFE8" />
      <circle cx="11" cy="40" r="6" fill="#D9DFE8" />
      <circle cx="109" cy="40" r="6" fill="#D9DFE8" />
    </g>
  );
}

export function BarberImage({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 80"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
      style={{ background: POLE_BACKGROUND }}
    >
      <BarberPole />
    </svg>
  );
}
