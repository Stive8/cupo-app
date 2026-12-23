import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OwnerOnly } from '../common/decorators/panel.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { GrantPremiumDto } from './dto/premium.dto';
import { PremiumService } from './premium.service';

@ApiTags('premium')
@ApiBearerAuth()
@Controller('premium')
export class PremiumController {
  constructor(private readonly premiumService: PremiumService) {}

  @OwnerOnly()
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Plan de un negocio propio' })
  getStatus(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.premiumService.getStatus(businessId, user.sub);
  }

  @OwnerOnly()
  @Post('business/:businessId/trial')
  @ApiOperation({ summary: 'Activa los días de prueba, una sola vez' })
  startTrial(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.premiumService.startTrial(businessId, user.sub);
  }

  @Roles(UserRole.ADMIN)
  @Get('admin')
  @ApiOperation({ summary: 'Todos los negocios y su plan' })
  findAll() {
    return this.premiumService.findAll();
  }

  @Roles(UserRole.ADMIN)
  @Post('admin/:businessId')
  @ApiOperation({ summary: 'Activa o alarga el Premium de un negocio' })
  grant(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: GrantPremiumDto,
  ) {
    return this.premiumService.grant(businessId, user.sub, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete('admin/:businessId/last')
  @ApiOperation({ summary: 'Quita lo último que se activó por error' })
  undoLast(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.premiumService.undoLast(businessId);
  }
}
