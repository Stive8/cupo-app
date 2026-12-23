import { Chip } from '@/components/kit';
import { WEEK } from '@/lib/staff-text';

/** Qué hace y qué días descansa una persona. */
export function StaffFields({
  services,
  skills,
  daysOff,
  onSkills,
  onDaysOff,
}: {
  services: { id: string; name: string }[];
  /** Ids de los servicios que hace. */
  skills: string[];
  daysOff: number[];
  onSkills: (ids: string[]) => void;
  onDaysOff: (days: number[]) => void;
}) {
  return (
    <>
      <div role="group" aria-label="Qué hace">
        <p className="mb-1.5 font-semibold">Qué hace</p>
        <div className="flex flex-wrap gap-2">
          {services.map(({ id, name }) => (
            <Chip
              key={id}
              selected={skills.includes(id)}
              onClick={() => onSkills(toggle(skills, id))}
            >
              {name}
            </Chip>
          ))}
        </div>
      </div>
      <div role="group" aria-label="Qué días descansa">
        <p className="mb-1.5 font-semibold">Qué días descansa</p>
        <div className="grid max-w-90 grid-cols-7 gap-1.5">
          {WEEK.map(({ day, letter, name }) => (
            <Chip
              key={day}
              aria-label={name}
              selected={daysOff.includes(day)}
              // Alguien que descansa toda la semana no atiende nunca.
              disabled={daysOff.length === 6 && !daysOff.includes(day)}
              onClick={() => onDaysOff(toggle(daysOff, day))}
              className="px-0"
            >
              {letter}
            </Chip>
          ))}
        </div>
      </div>
    </>
  );
}

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((each) => each !== value) : [...list, value];
