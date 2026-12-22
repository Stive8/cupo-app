import { EntityManager } from 'typeorm';
import {
  AvailabilitySlot,
  SlotStatus,
} from './entities/availability-slot.entity';

/** Bloquea la fila hasta el final de la transacción. */
export function lockSlot(
  manager: EntityManager,
  id: string,
): Promise<AvailabilitySlot | null> {
  return manager.findOne(AvailabilitySlot, {
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });
}

/** Horario futuro, sin bloquear y con cupo. */
export function isBookable(slot: AvailabilitySlot): boolean {
  return (
    slot.status === SlotStatus.AVAILABLE &&
    slot.bookedCount < slot.capacity &&
    slot.startTime > new Date()
  );
}

export async function occupySlot(
  manager: EntityManager,
  slot: AvailabilitySlot,
): Promise<void> {
  slot.bookedCount += 1;
  if (slot.bookedCount >= slot.capacity) {
    slot.status = SlotStatus.BOOKED;
  }
  await manager.save(slot);
}

/** Libera un cupo. Un horario que el dueño bloqueó sigue bloqueado. */
export async function releaseSlot(
  manager: EntityManager,
  slotId: string,
): Promise<void> {
  const slot = await lockSlot(manager, slotId);
  if (!slot) return;
  slot.bookedCount = Math.max(0, slot.bookedCount - 1);
  if (slot.status === SlotStatus.BOOKED) {
    slot.status = SlotStatus.AVAILABLE;
  }
  await manager.save(slot);
}
