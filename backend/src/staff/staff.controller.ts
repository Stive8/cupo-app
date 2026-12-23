import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Panel } from '../common/decorators/panel.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';
import { StaffService } from './staff.service';

@ApiTags('staff')
@Controller('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Public()
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Quienes atienden en un negocio' })
  findAllByBusiness(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.staffService.findAllByBusiness(businessId);
  }

  @Panel()
  @Post()
  @ApiOperation({ summary: 'Agrega a alguien que atiende' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateStaffDto) {
    return this.staffService.create(user.sub, dto);
  }

  @Panel()
  @Patch(':id')
  @ApiOperation({ summary: 'Cambia nombre, servicios o días de descanso' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.update(id, user.sub, dto);
  }

  @Panel()
  @Delete(':id')
  @ApiOperation({ summary: 'Quita (soft delete) a alguien que ya no atiende' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.staffService.remove(id, user.sub);
  }
}
