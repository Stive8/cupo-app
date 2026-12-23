import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Booking } from './entities/booking.entity';
import {
  BookingActor,
  BookingEvent,
  BookingEventDetails,
  BookingEventType,
} from './entities/booking-event.entity';
import { ActivityView, BookingEventView } from './dto/booking-view.dto';

/** Lo más reciente alcanza para aclarar qué pasó. */
const RECENT = 100;

const asView = (event: BookingEvent): BookingEventView => ({
  id: event.id,
  type: event.type,
  actor: event.actor,
  actorName: event.user?.fullName ?? null,
  details: event.details,
  createdAt: event.createdAt,
});

/** Quién hizo algo. Del negocio se guarda la persona: el dueño o un encargado. */
export interface Actor {
  actor: BookingActor;
  userId: string | null;
}

export const CUSTOMER: Actor = { actor: BookingActor.CUSTOMER, userId: null };
export const SYSTEM: Actor = { actor: BookingActor.SYSTEM, userId: null };
export const fromBusiness = (userId: string): Actor => ({
  actor: BookingActor.BUSINESS,
  userId,
});

/** El historial de cada reserva: quién hizo qué y cuándo. */
@Injectable()
export class BookingEventsService {
  constructor(
    @InjectRepository(BookingEvent)
    private readonly eventsRepository: Repository<BookingEvent>,
  ) {}

  /** Va en la misma transacción que el cambio: o quedan los dos, o ninguno. */
  async record(
    manager: EntityManager,
    bookingId: string,
    type: BookingEventType,
    by: Actor,
    details: BookingEventDetails = {},
  ): Promise<void> {
    await manager.insert(BookingEvent, {
      ...by,
      bookingId,
      type,
      details,
      // now() es cuando empezó la transacción, y pudo esperar turno.
      createdAt: new Date(),
    });
  }

  /** Lo último que pasó en todas las reservas de un negocio, lo más nuevo primero. */
  async findRecent(businessId: string): Promise<ActivityView[]> {
    const events = await this.eventsRepository.find({
      where: { booking: { businessId } },
      relations: {
        user: true,
        booking: { user: true, service: true, staffMember: true },
      },
      order: { createdAt: 'DESC' },
      take: RECENT,
      withDeleted: true,
    });
    return events.map((event) => ({
      ...asView(event),
      booking: {
        id: event.booking.id,
        customerName:
          event.booking.user?.fullName ??
          event.booking.customerName ??
          'Sin nombre',
        serviceName: event.booking.service.name,
        staffName: event.booking.staffMember?.name ?? null,
        startTime: event.booking.startTime,
      },
    }));
  }

  async findAll(booking: Booking): Promise<BookingEventView[]> {
    const events = await this.eventsRepository.find({
      where: { bookingId: booking.id },
      relations: { user: true },
      order: { createdAt: 'ASC' },
      // Un encargado conserva su nombre aunque ya no tenga cuenta.
      withDeleted: true,
    });
    const views = events.map(asView);
    if (views.some(({ type }) => type === BookingEventType.CREATED)) {
      return views;
    }
    // Las reservas de antes del historial al menos dicen cuándo se hicieron.
    return [
      {
        id: booking.id,
        type: BookingEventType.CREATED,
        actor: booking.byBusiness
          ? BookingActor.BUSINESS
          : BookingActor.CUSTOMER,
        actorName: null,
        details: {},
        createdAt: booking.createdAt,
      },
      ...views,
    ];
  }
}
