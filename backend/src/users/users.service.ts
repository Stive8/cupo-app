import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { User } from './entities/user.entity';

export const EMAIL_TAKEN =
  'Ese correo ya tiene una cuenta. Inicia sesión o usa otro';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(
    email: string,
    manager: EntityManager = this.usersRepository.manager,
  ): Promise<User | null> {
    return manager.findOne(User, { where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  async create(
    data: Partial<User>,
    manager: EntityManager = this.usersRepository.manager,
  ): Promise<User> {
    const user = manager.create(User, data);
    try {
      return await manager.save(user);
    } catch (error) {
      // Dos registros simultáneos con el mismo correo: gana el primero.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException(EMAIL_TAKEN);
      }
      throw error;
    }
  }
}
