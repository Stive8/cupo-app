import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { codeChannel } from '../common/code-channel';
import { Public } from '../common/decorators/public.decorator';
import { EmailService } from './email.service';
import { WhatsAppService } from './whatsapp.service';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly config: ConfigService,
    private readonly whatsApp: WhatsAppService,
    private readonly emailService: EmailService,
  ) {}

  @Public()
  @Get('channels')
  @ApiOperation({
    summary:
      'Por dónde salen avisos y códigos, para no prometer lo que no llega',
  })
  getChannels() {
    return {
      whatsapp: this.whatsApp.canWriteTo(),
      email: this.emailService.canSend(),
      codes: codeChannel(this.config),
    };
  }
}
