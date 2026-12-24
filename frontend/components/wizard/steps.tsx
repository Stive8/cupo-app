'use client';

import { useState, type ReactNode } from 'react';
import { BarberImage } from '@/components/barber-pole';
import { CourtImage, CourtStrip } from '@/components/court-image';
import { Chip, Note, Option, RoundButton, SelectField, TextField, Action } from '@/components/kit';
import { PhoneField } from '@/components/booking/phone-field';
import { COURT_KINDS, courtKind, kindFrom, MAX_KIND_LENGTH, nextCourtName } from '@/lib/courts';
import {
  formatCents,
  formatDuration,
  formatMinute,
  formatPesosInput,
  parsePesos,
  plainText,
  plural,
} from '@/lib/format';
import { LATEST_CLOSE } from '@/lib/schedule';
import { groupBy } from '@/lib/utils';
import { VERTICALS } from '@/lib/verticals';
import type { City, DayHours } from '@/lib/types/api';
import {
  dayGroups,
  DEFAULT_HOURS,
  isBarbershop,
  offeredServices,
  sameWeekdays,
  toPriceInput,
  WEEKDAYS,
  type CourtDraft,
  type Draft,
  type PriceRules,
  type Prices,
  type StepName,
} from './draft';
import {
  describeDeposit,
  summarizeHours,
  summarizePrices,
  summarizeServices,
  summarizeStaff,
} from './summary';

export interface StepProps {
  draft: Draft;
  change: (patch: Partial<Draft>) => void;
}

/** Fotos elegidas en el registro; se suben al publicar. */
export type PhotoDrafts = Record<string, { file: File; url: string }>;

export function Question({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="titulo-1 text-pretty">
        {title}
      </h1>
      {children && <p className="mt-2 text-muted-foreground">{children}</p>}
    </div>
  );
}

export function NameStep({ draft, change }: StepProps) {
  return (
    <>
      <Question title="¿Cómo se llama tu negocio?">
        Usa el nombre con el que te conocen tus clientes.
      </Question>
      <TextField
        label="Nombre del negocio"
        value={draft.name}
        onChange={(event) => change({ name: event.target.value })}
        placeholder={isBarbershop(draft) ? 'Ej.: Barbería La 45' : 'Ej.: Canchas La 80'}
        maxLength={120}
      />
      <div>
        <PhoneField
          label="Celular para tus clientes"
          value={draft.phone}
          onChange={(phone) => change({ phone })}
        />
        <p className="mt-1.5 text-[15px] text-muted-foreground">
          Lo ven quienes reservan, para escribirte si necesitan algo.
        </p>
      </div>
    </>
  );
}

const QUICK_CITIES = ['11001', '05001', '76001', '08001', '13001', '68001'];
const MAX_MATCHES = 6;

export const cityLabel = (city: City) =>
  `${city.name}, ${city.code === '11001' ? 'D.C.' : city.department}`;

function searchCities(cities: City[], query: string): City[] {
  const text = plainText(query);
  if (text.length < 2) return [];
  // Primero el nombre exacto, luego los que empiezan igual y al final los que lo contienen.
  const rank = (name: string) => (name === text ? 0 : name.startsWith(text) ? 1 : 2);
  return cities
    .map((city) => ({ city, name: plainText(city.name) }))
    .filter(({ name }) => name.includes(text))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .slice(0, MAX_MATCHES)
    .map(({ city }) => city);
}

export function PlaceStep({ draft, change, cities }: StepProps & { cities: City[] }) {
  const [query, setQuery] = useState('');
  const matches = draft.city ? [] : searchCities(cities, query);
  const quick = QUICK_CITIES.flatMap((code) => cities.find((city) => city.code === code) ?? []);

  function choose(city: City) {
    setQuery('');
    change({ city });
  }

  return (
    <>
      <Question
        title={isBarbershop(draft) ? '¿Dónde queda tu barbería?' : '¿Dónde quedan tus canchas?'}
      >
        Con esta dirección llegan tus clientes.
      </Question>
      <div className="flex flex-col gap-2.5">
        <TextField
          label="Ciudad o municipio"
          value={draft.city ? cityLabel(draft.city) : query}
          onChange={(event) => {
            setQuery(event.target.value);
            change({ city: null });
          }}
          placeholder="Escribe y elige de la lista"
          autoComplete="off"
          maxLength={60}
        />
        {!draft.city && !query && (
          <div className="flex flex-wrap gap-2">
            {quick.map((city) => (
              <Chip key={city.code} onClick={() => choose(city)}>
                {city.name}
              </Chip>
            ))}
          </div>
        )}
        {matches.length > 0 && (
          <div className="overflow-hidden rounded-boton border border-line">
            {matches.map((city) => (
              <button
                key={city.code}
                type="button"
                onClick={() => choose(city)}
                className="block min-h-12 w-full cursor-pointer border-b px-4 py-2 text-left outline-none last:border-b-0 hover:bg-muted focus-visible:bg-accent"
              >
                <strong>{city.name}</strong>{' '}
                <span className="text-muted-foreground">{city.department}</span>
              </button>
            ))}
          </div>
        )}
        {!draft.city && query.trim().length > 1 && matches.length === 0 && (
          <p role="status" className="font-semibold text-destructive">
            No hay ningún municipio con ese nombre. Revisa cómo lo escribiste.
          </p>
        )}
      </div>
      <TextField
        label="Dirección"
        value={draft.address}
        onChange={(event) => change({ address: event.target.value })}
        placeholder="Ej.: Calle 80 # 20-10"
        maxLength={200}
      />
    </>
  );
}

export function CourtsStep({ draft, change }: StepProps) {
  function add(kind: string) {
    const twin = draft.courts.find((court) => court.kind === kind);
    const court: CourtDraft = {
      id: String(Math.max(0, ...draft.courts.map((other) => Number(other.id))) + 1),
      kind,
      name: nextCourtName(draft.courts),
      durationMinutes: draft.durationMinutes,
      price: twin?.price ?? 0,
      nightPrice: twin?.nightPrice ?? 0,
      weekendPrice: twin?.weekendPrice ?? 0,
      weekendNightPrice: twin?.weekendNightPrice ?? 0,
      group: kind,
    };
    change({ courts: [...draft.courts, court] });
  }

  const kinds = [
    ...new Set([
      ...Object.keys(COURT_KINDS),
      ...draft.courts.flatMap(({ kind }) => (kind ? [kind] : [])),
    ]),
  ];

  function removeLast(kind: string) {
    const last = draft.courts.findLast((court) => court.kind === kind);
    change({ courts: draft.courts.filter((court) => court !== last) });
  }

  return (
    <>
      <Question title="¿Qué canchas tienes?">
        Suma una por cada cancha física. Cada una tendrá su propia agenda.
      </Question>
      <div className="grid gap-3 sm:grid-cols-2">
        {kinds.map((kind) => {
          const { label } = courtKind(kind);
          const count = draft.courts.filter((court) => court.kind === kind).length;
          return (
            <div
              key={kind}
              className={`flex items-center gap-3 rounded-tarjeta border p-3 ${count ? 'border-primary' : 'border-line'}`}
            >
              <CourtImage kind={kind} className="h-11 w-16.5 shrink-0 rounded-md" />
              <span className="flex-1 leading-tight font-semibold">{label}</span>
              <div className="flex items-center gap-1.5">
                {count > 0 && (
                  <>
                    <RoundButton
                      onClick={() => removeLast(kind)}
                      aria-label={`Quitar cancha de ${label}`}
                    >
                      −
                    </RoundButton>
                    <span aria-live="polite" className="min-w-5 text-center font-bold">
                      {count}
                    </span>
                  </>
                )}
                <RoundButton onClick={() => add(kind)} aria-label={`Agregar cancha de ${label}`}>
                  +
                </RoundButton>
              </div>
            </div>
          );
        })}
      </div>
      <OtherKind onAdd={add} />
    </>
  );
}

/** Para la cancha que no está en la lista, con el nombre que le diga el negocio. */
export function OtherKind({ onAdd }: { onAdd: (kind: string) => void }) {
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);

  function add() {
    const kind = kindFrom(text);
    setFailed(!kind);
    if (!kind) return;
    onAdd(kind);
    setText('');
  }

  return (
    <div>
      <div className="flex items-end gap-2.5">
        <div className="min-w-0 flex-1">
          <TextField
            label="¿Tienes de otro tipo?"
            value={text}
            onChange={({ target }) => {
              setText(target.value);
              setFailed(false);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              // Que no pase al siguiente paso ni guarde: solo la agrega.
              event.preventDefault();
              add();
            }}
            placeholder="Ej.: Fútbol 10 o Vóley playa"
            maxLength={MAX_KIND_LENGTH}
          />
        </div>
        <Action variant="secondary" disabled={!text.trim()} onClick={add}>
          Agregar
        </Action>
      </div>
      {failed && (
        <p role="alert" className="mt-1.5 font-semibold text-destructive">
          Escribe un nombre de al menos 2 letras, sin símbolos.
        </p>
      )}
    </div>
  );
}

export function NamesStep({
  draft,
  change,
  photos,
  onPhoto,
}: StepProps & { photos: PhotoDrafts; onPhoto: (courtId: string, file: File) => void }) {
  return (
    <>
      <Question title="Así verán tus canchas">
        Cámbiales el nombre si quieres. Las fotos son opcionales y las puedes subir después.
      </Question>
      <div className="grid gap-5 sm:grid-cols-2">
        {draft.courts.map((court) => (
          <div key={court.id} className="flex flex-col gap-2.5">
            <div className="relative">
              <CourtImage
                kind={court.kind}
                photo={photos[court.id]?.url}
                alt={court.name}
                className="aspect-3/2 rounded-tarjeta"
              />
              <PhotoInput
                label={photos[court.id] ? 'Cambiar foto' : 'Agregar foto'}
                onFile={(file) => onPhoto(court.id, file)}
              />
            </div>
            <TextField
              label={courtKind(court.kind).label}
              value={court.name}
              onChange={(event) =>
                change({
                  courts: draft.courts.map((other) =>
                    other === court ? { ...court, name: event.target.value } : other,
                  ),
                })
              }
              maxLength={120}
            />
          </div>
        ))}
      </div>
    </>
  );
}

export function PhotoInput({
  label,
  disabled,
  onFile,
}: {
  label: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  return (
    <label className="absolute right-2.5 bottom-2.5 flex min-h-11 cursor-pointer items-center rounded-lg bg-background px-3.5 text-sm font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
      {label}
      <input
        type="file"
        accept="image/*"
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = '';
        }}
      />
    </label>
  );
}

export const DURATIONS = [60, 90, 120];

export function DurationStep({ draft, change }: StepProps) {
  const minutes = draft.durationMinutes;
  const evening = Array.from({ length: Math.max(2, Math.ceil(180 / minutes)) }, (_, i) => ({
    from: formatMinute(18 * 60 + i * minutes),
    to: formatMinute(18 * 60 + (i + 1) * minutes),
  }));

  return (
    <>
      <Question title="¿Cuánto dura un partido?">
        Los turnos van seguidos: cuando termina uno, empieza el siguiente.
      </Question>
      <div className="grid grid-cols-3 gap-3">
        {DURATIONS.map((duration) => (
          <Option
            key={duration}
            selected={duration === minutes}
            onClick={() =>
              change({
                durationMinutes: duration,
                courts: draft.courts.map((court) => ({ ...court, durationMinutes: duration })),
              })
            }
            className="px-1.5 py-4.5 text-center text-lg font-semibold"
          >
            {formatDuration(duration)}
          </Option>
        ))}
      </div>
      <div>
        <h2 className="mb-3 titulo-3">Así quedaría una noche</h2>
        <ul className="flex gap-1">
          {evening.map(({ from, to }) => (
            <li
              key={from}
              className="min-w-0 flex-1 rounded-lg bg-primary px-2 py-3.5 text-sm leading-snug font-semibold text-primary-foreground"
            >
              {from}
              <br />a {to}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-muted-foreground">
          Cada turno se reserva por separado, y cada cancha lleva los suyos. Si alguien toma uno,
          los demás siguen libres.
        </p>
      </div>
      <p className="text-muted-foreground">
        ¿Una cancha dura distinto? Lo cambias después en “Mi negocio”.
      </p>
    </>
  );
}

const DAY_MINUTES = 24 * 60;
const HALF_HOUR = 30;
const MIN_OPEN = 120;

/** Cada media hora entre dos momentos, más el valor actual si se sale de ahí. */
function timeOptions(from: number, to: number, current: number): number[] {
  const options = new Set([current]);
  for (let minute = from; minute <= to; minute += HALF_HOUR) options.add(minute);
  return [...options].sort((a, b) => a - b);
}

function TimeSelect({
  label,
  value,
  from,
  to,
  onChange,
}: {
  label: string;
  value: number;
  from: number;
  to: number;
  onChange: (minute: number) => void;
}) {
  const options = timeOptions(from, to, value);
  const nextDay = options.filter((minute) => minute > DAY_MINUTES);
  const toOption = (minute: number) => (
    <option key={minute} value={minute}>
      {formatMinute(minute)}
    </option>
  );
  return (
    <SelectField
      label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {options.filter((minute) => minute <= DAY_MINUTES).map(toOption)}
      {nextDay.length > 0 && <optgroup label="Del otro día">{nextDay.map(toOption)}</optgroup>}
    </SelectField>
  );
}

function describeHours(hours: DayHours, durations: number[]): string {
  if (!hours) return 'Cerrado';
  if (durations.length > 1) {
    return `El último partido termina a más tardar a las ${formatMinute(hours.close)}`;
  }
  const [duration] = durations;
  const turns = Math.floor((hours.close - hours.open) / duration);
  const last = hours.open + (turns - 1) * duration;
  return turns
    ? `${plural(turns, 'turno', 'turnos')} por cancha. El último, de ${formatMinute(last)} a ${formatMinute(last + duration)}`
    : 'No alcanza para un partido';
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className="group flex h-11 w-14 shrink-0 cursor-pointer items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <span className="flex h-8 w-14 rounded-full bg-input p-1 transition-colors group-aria-checked:bg-primary">
        <span className="size-6 rounded-full bg-white transition-transform group-aria-checked:translate-x-6 motion-reduce:transition-none" />
      </span>
    </button>
  );
}

/** Si abre esos días, y de qué hora a qué hora. */
function DaySection({
  label,
  hours,
  initial,
  durations,
  onChange,
}: {
  label: string;
  hours: DayHours;
  /** Con lo que empieza al prenderlo. */
  initial: DayHours;
  /** Lo que duran los partidos; vacío en una barbería. */
  durations: number[];
  onChange: (hours: DayHours) => void;
}) {
  const unused =
    hours && durations.length === 1 ? (hours.close - hours.open) % durations[0] : 0;
  return (
    <section className="flex flex-col gap-3.5 border-b py-4.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="titulo-3">{label}</h2>
          <p className="text-[15px] text-muted-foreground">
            {durations.length > 0
              ? describeHours(hours, durations)
              : hours
                ? `De ${formatMinute(hours.open)} a ${formatMinute(hours.close)}`
                : 'Cerrado'}
          </p>
        </div>
        <Switch
          label={`Abrir ${label.toLowerCase()}`}
          checked={hours !== null}
          onChange={() => onChange(hours ? null : initial)}
        />
      </div>
      {hours && (
        <div className="grid grid-cols-2 gap-3">
          <TimeSelect
            label="Abre"
            value={hours.open}
            from={5 * 60}
            to={20 * 60}
            onChange={(open) =>
              onChange({
                open,
                close: Math.min(Math.max(hours.close, open + MIN_OPEN), open + DAY_MINUTES),
              })
            }
          />
          <TimeSelect
            label="Cierra"
            value={hours.close}
            from={7 * 60}
            to={LATEST_CLOSE}
            onChange={(close) =>
              onChange({
                open: Math.max(Math.min(hours.open, close - MIN_OPEN), close - DAY_MINUTES),
                close,
              })
            }
          />
        </div>
      )}
      {hours && unused > 0 && (
        <Note>
          Quedan {unused} minutos sin usar al final. Con partidos de {formatDuration(durations[0])}{' '}
          te conviene cerrar a las {formatMinute(hours.close - unused)}.
        </Note>
      )}
    </section>
  );
}

export function HoursStep({ draft, change }: StepProps) {
  const [separate, setSeparate] = useState(() => !sameWeekdays(draft.hours));
  const courtDurations = [...new Set(draft.courts.map((court) => court.durationMinutes))];
  const durations = isBarbershop(draft)
    ? []
    : courtDurations.length
      ? courtDurations
      : [draft.durationMinutes];

  const setDays = (days: number[], hours: DayHours) =>
    change({ hours: draft.hours.map((current, day) => (days.includes(day) ? hours : current)) });

  return (
    <>
      <Question title="¿A qué horas abres?">
        Este horario se repite todas las semanas. Si cierras después de medianoche, esas horas salen
        en la agenda del día en que abriste.
      </Question>
      <div>
        {dayGroups(separate).map(({ label, days }) => (
          <DaySection
            key={label}
            label={label}
            hours={draft.hours[days[0]]}
            initial={DEFAULT_HOURS[days[0]]}
            durations={durations}
            onChange={(hours) => setDays(days, hours)}
          />
        ))}
        {draft.hasHolidayHours && (
          <DaySection
            label="Festivos"
            hours={draft.holidayHours}
            initial={draft.hours[0] ?? DEFAULT_HOURS[0]}
            durations={durations}
            onChange={(holidayHours) => change({ holidayHours })}
          />
        )}
        <div className="mt-3 flex flex-col items-start">
          <Action
            variant="link"
            onClick={() => {
              if (separate) setDays(WEEKDAYS, draft.hours[1]);
              setSeparate(!separate);
            }}
          >
            {separate
              ? 'Usar el mismo horario de lunes a viernes'
              : 'Poner un horario distinto cada día'}
          </Action>
          <Action
            variant="link"
            onClick={() =>
              // Lo más común es que un festivo abra como un domingo.
              change({ hasHolidayHours: !draft.hasHolidayHours, holidayHours: draft.hours[0] })
            }
          >
            {draft.hasHolidayHours
              ? 'Abrir los festivos como cualquier día'
              : 'Poner otro horario en los festivos'}
          </Action>
        </div>
      </div>
    </>
  );
}

const NIGHT_STARTS = { from: 15 * 60, to: 21 * 60 };

export function PriceField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (pesos: number) => void;
}) {
  return (
    <div className="relative">
      <TextField
        label={label}
        inputMode="numeric"
        autoComplete="off"
        value={formatPesosInput(value)}
        onChange={(event) => onChange(parsePesos(event.target.value))}
        placeholder="0"
        className="pl-9 text-xl font-bold"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-4 text-xl font-bold"
      >
        $
      </span>
    </div>
  );
}

/** Un campo por cada precio que cobra: de día, de noche y en fin de semana. */
export function PriceFields({
  prices,
  rules: { hasNightPrice, hasWeekendPrice },
  nightStartsAt,
  onChange,
}: {
  prices: Prices;
  rules: PriceRules;
  nightStartsAt: number;
  onChange: (patch: Partial<Prices>) => void;
}) {
  const night = formatMinute(nightStartsAt);
  const pair = (day: 'price' | 'weekendPrice', dark: 'nightPrice' | 'weekendNightPrice') => (
    <div className="grid gap-3 sm:grid-cols-2">
      <PriceField
        label={hasNightPrice ? `Hasta las ${night}` : 'Precio por partido'}
        value={prices[day]}
        onChange={(pesos) => onChange({ [day]: pesos })}
      />
      {hasNightPrice && (
        <PriceField
          label={`Desde las ${night}`}
          value={prices[dark]}
          onChange={(pesos) => onChange({ [dark]: pesos })}
        />
      )}
    </div>
  );
  if (!hasWeekendPrice) return pair('price', 'nightPrice');
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Lunes a viernes">
        <p className="mb-1.5 text-muted-foreground">Lunes a viernes</p>
        {pair('price', 'nightPrice')}
      </div>
      <div role="group" aria-label="Sábados, domingos y festivos">
        <p className="mb-1.5 text-muted-foreground">Sábados, domingos y festivos</p>
        {pair('weekendPrice', 'weekendNightPrice')}
      </div>
    </div>
  );
}

export function PriceStep({ draft, change }: StepProps) {
  const groups = groupBy(draft.courts, (court) => court.group);

  const setPrice = (group: string, patch: Partial<CourtDraft>) =>
    change({
      courts: draft.courts.map((court) => (court.group === group ? { ...court, ...patch } : court)),
    });

  /** Empieza con los precios de siempre, para solo cambiar los que son distintos. */
  const toggleWeekend = () =>
    change({
      hasWeekendPrice: !draft.hasWeekendPrice,
      courts: draft.courts.map((court) => ({
        ...court,
        weekendPrice: court.weekendPrice || court.price,
        weekendNightPrice: court.weekendNightPrice || court.nightPrice,
      })),
    });

  return (
    <>
      <Question title="¿Cuánto cuesta un partido?">
        Precio total por turno, en pesos. No por persona.
      </Question>
      <div className="grid grid-cols-2 gap-3">
        <Option
          selected={!draft.hasNightPrice}
          onClick={() => change({ hasNightPrice: false })}
        >
          <span className="block font-bold">Igual todo el día</span>
          <span className="block text-[15px] text-muted-foreground">Un solo precio</span>
        </Option>
        <Option selected={draft.hasNightPrice} onClick={() => change({ hasNightPrice: true })}>
          <span className="block font-bold">De día más barato</span>
          <span className="block text-[15px] text-muted-foreground">Uno de día y otro de noche</span>
        </Option>
      </div>
      {draft.hasNightPrice && (
        <TimeSelect
          label="¿Desde qué hora cobras precio de noche?"
          value={draft.nightStartsAt}
          {...NIGHT_STARTS}
          onChange={(nightStartsAt) => change({ nightStartsAt })}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Otro precio el fin de semana</p>
          <p className="text-[15px] text-muted-foreground">Sábados, domingos y festivos</p>
        </div>
        <Switch
          label="Otro precio el fin de semana"
          checked={draft.hasWeekendPrice}
          onChange={toggleWeekend}
        />
      </div>
      {[...groups].map(([group, courts]) => {
        const [first] = courts;
        const { label } = courtKind(first.kind);
        const isSplit = [...groups.values()].filter(([c]) => c.kind === first.kind).length > 1;
        return (
          <fieldset key={group}>
            <legend className="mb-2">
              <span className="mr-2.5 titulo-3">{label}</span>
              <span className="text-[15px] text-muted-foreground">
                {isSplit
                  ? courts.map((court) => court.name).join(', ')
                  : plural(courts.length, 'cancha', 'canchas')}
                , {formatDuration(first.durationMinutes)}
              </span>
            </legend>
            <PriceFields
              prices={first}
              rules={draft}
              nightStartsAt={draft.nightStartsAt}
              onChange={(patch) => setPrice(group, patch)}
            />
          </fieldset>
        );
      })}
    </>
  );
}

const DEPOSITS = [20, 30, 50];
const USUAL_DEPOSIT = 30;

export function DepositStep({
  draft,
  change,
  forStaff = null,
}: StepProps & {
  /** Al encargado no se le muestra la cuenta, solo si el dueño ya la puso. */
  forStaff?: { hasAccount: boolean } | null;
}) {
  const isManual = draft.depositPercentage > 0;
  const lacksAccount = forStaff !== null && !forStaff.hasAccount;
  const row = 'gap-1';

  return (
    <>
      <Question title="¿Pides anticipo para apartar?">
        Lo puedes cambiar cuando quieras.
      </Question>
      <div className="flex flex-col gap-3">
        <Option
          selected={!isManual}
          onClick={() => change({ depositPercentage: 0 })}
          className={row}
        >
          <span className="titulo-3">Sin anticipo</span>
          <span className="text-muted-foreground">
            Quien reserva confirma con un código en su celular y te paga todo al llegar.
          </span>
        </Option>
        <Option
          selected={isManual}
          disabled={lacksAccount}
          onClick={() => !isManual && change({ depositPercentage: USUAL_DEPOSIT })}
          className={row}
        >
          <span className="titulo-3">Anticipo manual</span>
          <span className="text-muted-foreground">
            {lacksAccount
              ? 'Primero el dueño debe decir a dónde se lo pagan.'
              : 'Te pagan a tu Nequi o a tu llave, te mandan el comprobante por WhatsApp y tú confirmas si llegó.'}
          </span>
        </Option>
        <Option disabled className={row}>
          <span className="titulo-3">Reservanza se encarga. Próximamente</span>
          <span className="text-muted-foreground">
            Pagan dentro de Reservanza y la reserva se aprueba sola. No revisas nada ni escribes a nadie.
          </span>
        </Option>
      </div>
      {isManual && <DepositAmount draft={draft} change={change} />}
      {isManual && !forStaff && <DirectPaymentFields draft={draft} change={change} />}
    </>
  );
}

function DepositAmount({ draft, change }: StepProps) {
  const isBarber = isBarbershop(draft);
  const service = offeredServices(draft)[0];
  const price = ((isBarber ? service?.price : draft.courts[0]?.price) ?? 0) * 100;
  const deposit = Math.round((price * draft.depositPercentage) / 100);
  const options = [...new Set([...DEPOSITS, draft.depositPercentage])].sort((a, b) => a - b);

  return (
    <section className="flex flex-col gap-3 border-t pt-6">
      <h2 className="titulo-2">¿Cuánto pides?</h2>
      <div className="flex flex-wrap gap-2.5">
        {options.map((percentage) => (
          <Chip
            key={percentage}
            selected={percentage === draft.depositPercentage}
            onClick={() => change({ depositPercentage: percentage })}
          >
            {percentage}%
          </Chip>
        ))}
      </div>
      {price > 0 && (
        <p className="text-muted-foreground">
          Por {isBarber ? `${service?.name.toLowerCase()} de` : 'un partido de'}{' '}
          {formatCents(price)} pagan {formatCents(deposit)} al reservar y{' '}
          {formatCents(price - deposit)} al llegar.
        </p>
      )}
    </section>
  );
}

function DirectPaymentFields({ draft, change }: StepProps) {
  return (
    <section className="flex flex-col gap-5 border-t pt-6">
      <div>
        <h2 className="titulo-2">¿A dónde te pagan el anticipo?</h2>
        <p className="mt-2 text-muted-foreground">
          Escribe tu Nequi, tu llave Bre-B o los dos. Llega directo a tu cuenta, sin pasar por
          Reservanza, y solo lo ve quien aparta una hora.
        </p>
      </div>
      <TextField
        label="A nombre de quién está la cuenta"
        value={draft.payHolder}
        onChange={({ target }) => change({ payHolder: target.value })}
        maxLength={80}
      />
      <PhoneField
        label="Nequi"
        value={draft.payNequi}
        onChange={(payNequi) => change({ payNequi })}
      />
      <TextField
        label="Llave Bre-B"
        value={draft.payBreb}
        onChange={({ target }) => change({ payBreb: target.value })}
        maxLength={92}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
      />
      <p className="text-muted-foreground">
        Guardamos la hora máximo 12 horas mientras confirmas. Si no te llegó, dilo en tu agenda y
        queda libre de una vez.
      </p>
    </section>
  );
}

export function SummaryRow({
  title,
  value,
  children,
}: {
  title: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-3">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="break-words text-muted-foreground">{value}</p>
      </div>
      {children}
    </div>
  );
}

export function ReviewStep({
  draft,
  photos,
  onEdit,
}: {
  draft: Draft;
  photos: PhotoDrafts;
  onEdit: (step: StepName) => void;
}) {
  const isBarber = isBarbershop(draft);
  const services = offeredServices(draft);
  const prices = isBarber
    ? services.map(({ price }) => price)
    : draft.courts.flatMap((court) =>
        Object.values(toPriceInput(court, draft)).flatMap((cents) => (cents ? [cents / 100] : [])),
      );
  const kinds = [...groupBy(draft.courts, (court) => court.kind)]
    .map(([kind, courts]) => `${courts.length} de ${courtKind(kind).label}`)
    .join(', ');
  const place = `${draft.address}, ${draft.city ? cityLabel(draft.city) : ''}`;
  const offer: [string, string, StepName][] = isBarber
    ? [
        ['Servicios', summarizeServices(services), 'servicios'],
        ['Barberos', summarizeStaff(draft), 'barberos'],
        ['Horario', summarizeHours({ ...draft, openingHours: draft.hours }), 'horario'],
      ]
    : [
        ['Canchas', kinds, 'canchas'],
        ['Duración del partido', formatDuration(draft.durationMinutes), 'duracion'],
        ['Horario', summarizeHours({ ...draft, openingHours: draft.hours }), 'horario'],
        ['Precio', summarizePrices(draft), 'precio'],
      ];
  const rows: [string, string, StepName][] = [
    ['Tipo de negocio', VERTICALS[draft.vertical ?? 'sports_field'].name, 'tipo'],
    ['Nombre y celular', `${draft.name}, ${draft.phone}`, 'nombre'],
    ['Ubicación', place, 'lugar'],
    ...offer,
    ['Anticipo', describeDeposit(draft.depositPercentage, true), 'anticipo'],
  ];

  return (
    <>
      <Question title="Revisa y envía">Así te verán los clientes cuando aprobemos tu negocio.</Question>
      <div className="overflow-hidden rounded-2xl border">
        {isBarber ? (
          <BarberImage className="h-37.5 w-full" />
        ) : (
          <CourtStrip
            courts={draft.courts.map((court) => ({ ...court, photo: photos[court.id]?.url }))}
            className="h-37.5"
          />
        )}
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4.5 py-4">
          <div>
            <h2 className="titulo-2">{draft.name}</h2>
            <p className="text-muted-foreground">{place}</p>
          </div>
          <p>
            <strong>Desde {formatCents(Math.min(...prices) * 100)}</strong>
            {!isBarber && ' por partido'}
          </p>
        </div>
      </div>
      <div>
        {rows.map(([title, value, step]) => (
          <SummaryRow key={step} title={title} value={value}>
            <Action
              variant="link"
              aria-label={`Cambiar ${title.toLowerCase()}`}
              onClick={() => onEdit(step)}
            >
              Cambiar
            </Action>
          </SummaryRow>
        ))}
      </div>
    </>
  );
}
