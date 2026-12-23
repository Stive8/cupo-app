import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { PhoneDto, VerifyPhoneDto } from './dto/phone.dto';
import { PhoneAuthService } from './phone-auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly phoneAuthService: PhoneAuthService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Registra la cuenta del dueño de un negocio' })
  @ApiResponse({
    status: 201,
    description: 'Usuario creado, retorna accessToken y datos del usuario',
  })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 409, description: 'El email ya está registrado' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  @ApiOperation({ summary: 'Autentica un usuario y retorna un JWT' })
  @ApiResponse({
    status: 200,
    description: 'Login exitoso, retorna accessToken y datos del usuario',
  })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Credenciales inválidas' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('phone/code')
  @ApiOperation({
    summary: 'Envía por WhatsApp un código para entrar con el celular',
  })
  @ApiResponse({ status: 429, description: 'Pidió muchos códigos seguidos' })
  @ApiResponse({ status: 503, description: 'WhatsApp no está configurado' })
  sendCode(@Body() { phone }: PhoneDto) {
    return this.phoneAuthService.sendCode(phone);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('phone/verify')
  @ApiOperation({ summary: 'Entra con el celular y el código recibido' })
  @ApiResponse({ status: 401, description: 'Código incorrecto o vencido' })
  verifyPhone(@Body() dto: VerifyPhoneDto) {
    return this.phoneAuthService.verify(dto);
  }
}
