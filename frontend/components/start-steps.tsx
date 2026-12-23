const STEPS = [
  ['Cuéntanos de tu negocio', 'Cómo se llama y dónde queda.'],
  ['Agrega lo que ofreces', 'Tus canchas, o tus servicios y quién los hace.'],
  [
    'Pon tu horario',
    'Con él armamos la agenda completa. No creas los turnos uno por uno.',
  ],
  [
    'Lo revisamos y sale publicado',
    'Comprobamos que tu negocio exista, para que la gente reserve con confianza. Mientras tanto ya usas tu agenda.',
  ],
];

/** Lo que hace un negocio para empezar. `level` es el del título de cada paso. */
export function StartSteps({ level: Title }: { level: 'h2' | 'h3' }) {
  return (
    <ol>
      {STEPS.map(([title, text], i) => (
        <li key={title} className="flex gap-5 border-b py-5.5 last:border-b-0">
          <span className="w-6 shrink-0 letrero-2">{i + 1}</span>
          <div>
            <Title className="letrero-2">{title}</Title>
            <p className="text-muted-foreground">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
