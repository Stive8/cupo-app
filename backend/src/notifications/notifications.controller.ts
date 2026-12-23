import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Public()
  @Get('channels')
  @ApiOperation({
    summary: 'Por dónde salen mensajes, para no prometer avisos que no llegan',
  })
  getChannels() {
    return { whatsapp: this.notificationsService.canSendWhatsApp() };
  }
}
