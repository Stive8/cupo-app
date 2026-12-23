import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OwnerOnly } from '../common/decorators/panel.decorator';
import { AccountsService } from './accounts.service';
import {
  AccountsQueryDto,
  CreateExpenseDto,
  ReportQueryDto,
  StaffShareDto,
} from './dto/accounts.dto';

@ApiTags('accounts')
@OwnerOnly()
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get(':businessId')
  @ApiOperation({
    summary: 'Lo que entró y salió en el día, la semana o el mes',
  })
  getSummary(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: AccountsQueryDto,
  ) {
    return this.accountsService.getSummary(businessId, user.sub, query.period);
  }

  @Get(':businessId/report')
  @ApiOperation({
    summary: 'Un mes completo, comparado con el anterior (Premium)',
  })
  getReport(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.accountsService.getReport(businessId, user.sub, query.month);
  }

  @Patch('staff/:id/share')
  @ApiOperation({ summary: 'Qué parte de sus servicios le toca (Premium)' })
  setShare(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StaffShareDto,
  ) {
    return this.accountsService.setShare(id, user.sub, dto.percentage ?? null);
  }

  @Post(':businessId/expenses')
  @ApiOperation({ summary: 'Anota un gasto' })
  createExpense(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.accountsService.createExpense(businessId, user.sub, dto);
  }

  @Delete('expenses/:id')
  @ApiOperation({ summary: 'Borra un gasto anotado por error' })
  removeExpense(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accountsService.removeExpense(id, user.sub);
  }
}
