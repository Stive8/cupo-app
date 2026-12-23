'use client';

import { useState, type ReactNode } from 'react';
import { CheckIcon, XIcon } from 'lucide-react';
import { BarberImage } from '@/components/barber-pole';
import { CourtImage } from '@/components/court-image';
import { Action, Option, SelectField, TextField } from '@/components/kit';
import { StaffAvatar } from '@/components/staff-avatar';
import { StaffFields } from '@/components/staff-fields';
import { formatDuration } from '@/lib/format';
import { describeStaff } from '@/lib/staff-text';
import { cn } from '@/lib/utils';
import { OPEN_VERTICALS, SERVICE_DURATIONS, VERTICALS } from '@/lib/verticals';
import {
  addTyped,
  chooseVertical,
  offeredServices,
  skillsOf,
  type ServiceDraft,
  type StaffDraft,
} from './draft';
import { PriceField, Question, type StepProps } from './steps';

export function TypeStep({ draft, change }: StepProps) {
  return (
    <>
      <Question title="¿Qué tipo de negocio tienes?">
        Con esto te preguntamos solo lo que te sirve.
      </Question>
      <div className="flex flex-col gap-3">
        {OPEN_VERTICALS.map((vertical) => (
          <Option
            key={vertical}
            selected={vertical === draft.vertical}
            onClick={() => change(chooseVertical(draft, vertical))}
            className="flex-row items-center gap-4"
          >
            {vertical === 'barbershop' ? (
              <BarberImage className="h-16 w-24 shrink-0 rounded-[10px]" />
            ) : (
              <CourtImage kind="football_5" className="h-16 w-24 shrink-0 rounded-[10px]" />
            )}
            <span>
              <span className="block letrero-3">
                {VERTICALS[vertical].name}
              </span>
              <span className="block text-muted-foreground">{VERTICALS[vertical].note}</span>
            </span>
          </Option>
        ))}
      </div>
      <p className="text-muted-foreground">
        ¿No ves el tuyo? Siguen maquillaje y veterinarias, y después más.
      </p>
    </>
  );
}

export function DurationSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (minutes: number) => void;
}) {
  return (
    <SelectField
      label="Cuánto dura"
      value={value}
      onChange={({ target }) => onChange(Number(target.value))}
    >
      {[...new Set([...SERVICE_DURATIONS, value])]
        .sort((a, b) => a - b)
        .map((minutes) => (
          <option key={minutes} value={minutes}>
            {formatDuration(minutes)}
          </option>
        ))}
    </SelectField>
  );
}

export function ServicesStep({ draft, change }: StepProps) {
  const edit = (id: string, patch: Partial<ServiceDraft>) =>
    change({
      services: draft.services.map((each) => (each.id === id ? { ...each, ...patch } : each)),
    });

  return (
    <>
      <Question title="¿Qué servicios haces?">
        Toca los tuyos y ponles precio. El tiempo es lo que ocupa en la agenda.
      </Question>
      <div className="flex flex-col gap-3">
        {draft.services.map(({ id, name, offered, durationMinutes, price }) => (
          <div
            key={id}
            className={cn(
              'rounded-[14px] border',
              offered ? 'border-primary bg-muted' : 'border-line',
            )}
          >
            <button
              type="button"
              aria-pressed={offered}
              onClick={() => edit(id, { offered: !offered })}
              className="flex min-h-15 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-4 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span className="min-w-0 letrero-3 break-words">{name}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-lg border text-white',
                  offered ? 'border-primary bg-primary' : 'border-input',
                )}
              >
                {offered && <CheckIcon className="size-5" strokeWidth={2.6} />}
              </span>
            </button>
            {offered && (
              <div className="grid grid-cols-2 gap-3 px-4 pb-4">
                <DurationSelect
                  value={durationMinutes}
                  onChange={(minutes) => edit(id, { durationMinutes: minutes })}
                />
                <PriceField
                  label="Precio"
                  value={price}
                  onChange={(pesos) => edit(id, { price: pesos })}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <AddField
        label="Otro servicio"
        placeholder="Ej.: Tinte"
        value={draft.newService}
        onChange={(newService) => change({ newService })}
        onAdd={() => change(addTyped(draft))}
      />
    </>
  );
}

export function StaffStep({ draft, change }: StepProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const services = offeredServices(draft);

  const edit = (id: string, patch: Partial<StaffDraft>) =>
    change({ staff: draft.staff.map((each) => (each.id === id ? { ...each, ...patch } : each)) });

  return (
    <>
      <Question title="¿Quiénes atienden?">
        Cada barbero tiene su propia agenda. Si trabajas solo, pon tu nombre.
      </Question>
      {draft.staff.length > 0 && (
        <div className="flex flex-col gap-3">
          {draft.staff.map((member, position) => {
            const { id, name, daysOff } = member;
            const skills = skillsOf(draft, member);
            return (
              <div
                key={id}
                className="flex flex-col gap-3 rounded-[14px] border border-line px-4 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <StaffAvatar name={name} position={position} />
                  <h2 className="min-w-0 flex-1 letrero-3 break-words">
                    {name}
                  </h2>
                  <button
                    type="button"
                    aria-label={`Quitar a ${name}`}
                    onClick={() => change({ staff: draft.staff.filter((each) => each !== member) })}
                    className="-mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
                  >
                    <XIcon className="size-5" aria-hidden="true" />
                  </button>
                </div>
                <Action
                  variant="link"
                  aria-expanded={editing === id}
                  onClick={() => setEditing(editing === id ? null : id)}
                  className="-my-2 min-h-11 self-start text-left"
                >
                  {skills.length === 0
                    ? 'Elige qué hace'
                    : describeStaff({
                        skills: skills.map((skill) => skill.name),
                        doesAll: skills.length === services.length,
                        daysOff,
                      })}
                </Action>
                {editing === id && (
                  <StaffFields
                    services={services}
                    skills={skills.map((skill) => skill.id)}
                    daysOff={daysOff}
                    onSkills={(ids) =>
                      edit(id, {
                        skips: services
                          .map((each) => each.id)
                          .filter((each) => !ids.includes(each)),
                      })
                    }
                    onDaysOff={(days) => edit(id, { daysOff: days })}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      <AddField
        label="Nombre del barbero"
        placeholder="Ej.: Andrés"
        maxLength={60}
        value={draft.newStaff}
        onChange={(newStaff) => change({ newStaff })}
        onAdd={() => change(addTyped(draft))}
      />
    </>
  );
}

/** Nombre y botón para sumarlo a la lista de arriba. */
function AddField({
  label,
  placeholder,
  value,
  maxLength = 120,
  onChange,
  onAdd,
}: {
  label: string;
  placeholder: string;
  value: string;
  maxLength?: number;
  onChange: (value: string) => void;
  onAdd: () => void;
}): ReactNode {
  return (
    <div className="flex items-end gap-3">
      <div className="flex-1">
        <TextField
          label={label}
          placeholder={placeholder}
          autoComplete="off"
          maxLength={maxLength}
          value={value}
          onChange={({ target }) => onChange(target.value)}
          onKeyDown={(event) => {
            // Enter suma a la lista; con la casilla vacía, sigue al paso siguiente.
            if (event.key !== 'Enter' || !value.trim()) return;
            event.preventDefault();
            onAdd();
          }}
        />
      </div>
      <Action variant="secondary" className="min-h-14" disabled={!value.trim()} onClick={onAdd}>
        Agregar
      </Action>
    </div>
  );
}
