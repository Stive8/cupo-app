import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, Not } from 'typeorm';
import { DEFAULT_APP_URL } from '../common/constants';
import { EmailService } from '../notifications/email.service';
import { User, UserRole } from '../users/entities/user.entity';
import { ReviewBusinessDto } from './dto/review-business.dto';
import { Business, BusinessStatus } from './entities/business.entity';

const SUBJECTS: Record<BusinessStatus, string> = {
  [BusinessStatus.ACTIVE]: 'Tu negocio ya está publicado en Reservanza',
  [BusinessStatus.PENDING]: 'Falta algo para publicar tu negocio en Reservanza',
  [BusinessStatus.SUSPENDED]: 'Suspendimos tu negocio en Reservanza',
};

/** Comprobar a mano que un negocio existe antes de que alguien pueda reservarle. */
@Injectable()
export class BusinessReviewsService {
  private readonly logger = new Logger(BusinessReviewsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  /** Lo aprueba, dice qué le falta o lo suspende. Las reservas hechas no se tocan. */
  async review(id: string, { status, note }: ReviewBusinessDto): Promise<void> {
    const business = await this.dataSource.manager.findOne(Business, {
      where: { id },
      relations: { owner: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    const isActive = status === BusinessStatus.ACTIVE;
    await this.dataSource.manager.update(
      Business,
      { id },
      {
        status,
        reviewedAt: isActive ? new Date() : null,
        reviewNote: isActive ? null : note,
      },
    );
    // Uno que ya estaba publicado solo quedó comprobado: no hay nada que contarle.
    if (isActive && business.status === status) return;
    await this.tellOwner(business, status, note);
  }

  /** Avisa a quienes administran Reservanza que hay uno por revisar. */
  async announce({ name, city }: Business): Promise<void> {
    const admins = await this.dataSource.manager.find(User, {
      where: { role: UserRole.ADMIN, email: Not(IsNull()) },
    });
    for (const { email } of admins) {
      await this.send(email!, `Negocio por revisar: ${name}`, [
        `${name}, de ${city}, quiere aparecer en Reservanza.`,
        `Comprueba que existe y apruébalo aquí: ${this.urlOf('/admin')}`,
      ]);
    }
  }

  private async tellOwner(
    { id, name, owner }: Business,
    status: BusinessStatus,
    note?: string,
  ): Promise<void> {
    // La cuenta del dueño pudo borrarse.
    if (!owner?.email) return;
    const panel = this.urlOf(`/panel/${id}`);
    const body: Record<BusinessStatus, string[]> = {
      [BusinessStatus.ACTIVE]: [
        `Revisamos ${name} y ya está publicado: tus clientes lo encuentran y pueden reservar.`,
        `Tu enlace para compartir: ${this.urlOf(`/negocios/${id}`)}`,
      ],
      [BusinessStatus.PENDING]: [
        `Revisamos ${name} y todavía falta algo: ${note}`,
        `Corrígelo y envíalo otra vez desde tu panel: ${panel}`,
      ],
      [BusinessStatus.SUSPENDED]: [
        `${name} dejó de salir en Reservanza. La razón: ${note}`,
        `Las reservas que ya tenías siguen en tu agenda: ${panel}`,
      ],
    };
    await this.send(owner.email, SUBJECTS[status], [
      `Hola, ${owner.fullName}.`,
      ...body[status],
    ]);
  }

  /** El correo es un aviso: si falla, la decisión igual queda y se ve en el panel. */
  private async send(
    to: string,
    subject: string,
    paragraphs: string[],
  ): Promise<void> {
    if (!this.emailService.canSend()) return;
    try {
      await this.emailService.send({
        to,
        subject,
        text: paragraphs.join('\n\n'),
      });
    } catch (error) {
      this.logger.error(
        `No salió el correo "${subject}": ${(error as Error).message}`,
      );
    }
  }

  private urlOf(path: string): string {
    return `${this.config.get<string>('APP_URL') || DEFAULT_APP_URL}${path}`;
  }
}
