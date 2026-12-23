import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import {
  DataSource,
  EntityManager,
  IsNull,
  MoreThan,
  Repository,
} from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { BusinessesService } from '../businesses/businesses.service';
import { AcceptInvitationDto, InviteMemberDto } from './dto/team.dto';
import { BusinessMember } from './entities/business-member.entity';

const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export interface MemberView {
  id: string;
  name: string;
  /** Null mientras no acepte la invitación. */
  email: string | null;
}

@Injectable()
export class TeamService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(BusinessMember)
    private readonly membersRepository: Repository<BusinessMember>,
    private readonly businessesService: BusinessesService,
    private readonly authService: AuthService,
  ) {}

  async findAll(businessId: string, ownerId: string): Promise<MemberView[]> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    const members = await this.membersRepository.find({
      where: { businessId },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
    return members.map(({ id, name, user }) => ({
      id,
      name,
      email: user?.email ?? null,
    }));
  }

  /** Crea la invitación. El código solo se entrega aquí: se guarda su huella. */
  async invite(
    businessId: string,
    ownerId: string,
    dto: InviteMemberDto,
  ): Promise<{ id: string; name: string; token: string }> {
    await this.businessesService.findOneOwned(businessId, ownerId);
    const token = randomBytes(24).toString('base64url');
    const member = await this.membersRepository.save(
      this.membersRepository.create({
        businessId,
        name: dto.name,
        userId: null,
        inviteHash: hash(token),
        inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * DAY_MS),
      }),
    );
    return { id: member.id, name: member.name, token };
  }

  /** Quita el acceso de inmediato. */
  async remove(id: string, ownerId: string): Promise<void> {
    const member = await this.membersRepository.findOne({ where: { id } });
    if (!member) {
      throw new NotFoundException('Encargado no encontrado');
    }
    await this.businessesService.findOneOwned(member.businessId, ownerId);
    await this.membersRepository.softRemove(member);
  }

  async getInvitation(
    token: string,
  ): Promise<{ name: string; businessName: string }> {
    const { name, businessId } = await this.findInvitation(
      this.dataSource.manager,
      token,
    );
    const business = await this.businessesService.findById(businessId);
    return { name, businessName: business.name };
  }

  /** Crea la cuenta del encargado, o usa la que ya tenía en otro negocio. */
  async accept(token: string, dto: AcceptInvitationDto) {
    return this.dataSource.transaction(async (manager) => {
      const member = await this.findInvitation(manager, token, true);
      await this.businessesService.findById(member.businessId, manager);
      const auth = await this.authService.registerOrLoginStaff(
        { ...dto, fullName: member.name },
        manager,
      );
      const repeated = await manager.exists(BusinessMember, {
        where: { businessId: member.businessId, userId: auth.user.id },
      });
      if (repeated) {
        throw new ConflictException('Ya tienes acceso a este negocio');
      }
      member.userId = auth.user.id;
      member.inviteHash = null;
      member.inviteExpiresAt = null;
      await manager.save(member);
      return auth;
    });
  }

  private async findInvitation(
    manager: EntityManager,
    token: string,
    lock = false,
  ): Promise<BusinessMember> {
    const member = await manager.findOne(BusinessMember, {
      where: {
        inviteHash: hash(token),
        inviteExpiresAt: MoreThan(new Date()),
        userId: IsNull(),
      },
      ...(lock && { lock: { mode: 'pessimistic_write' } }),
    });
    if (!member) {
      throw new NotFoundException(
        'Esta invitación venció o ya se usó. Pide otra al dueño del negocio',
      );
    }
    return member;
  }
}
