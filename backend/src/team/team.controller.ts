import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OwnerOnly } from '../common/decorators/panel.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AcceptInvitationDto, InviteMemberDto } from './dto/team.dto';
import { TeamService } from './team.service';

@ApiTags('team')
@Controller('team')
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @OwnerOnly()
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Encargados e invitaciones de un negocio propio' })
  findAll(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.teamService.findAll(businessId, user.sub);
  }

  @OwnerOnly()
  @Post('business/:businessId')
  @ApiOperation({ summary: 'Crea una invitación para un encargado' })
  invite(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.teamService.invite(businessId, user.sub, dto);
  }

  @OwnerOnly()
  @Delete(':id')
  @ApiOperation({ summary: 'Quita el acceso de un encargado' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teamService.remove(id, user.sub);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('invitations/:token')
  @ApiOperation({ summary: 'A quién y a qué negocio invita un enlace' })
  getInvitation(@Param('token') token: string) {
    return this.teamService.getInvitation(token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('invitations/:token/accept')
  @ApiOperation({ summary: 'Acepta la invitación e inicia sesión' })
  accept(@Param('token') token: string, @Body() dto: AcceptInvitationDto) {
    return this.teamService.accept(token, dto);
  }
}
