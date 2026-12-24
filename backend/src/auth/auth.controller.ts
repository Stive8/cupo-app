import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { EmailDto, VerifyEmailDto } from './dto/email.dto';
import { PhoneDto, VerifyPhoneDto } from './dto/phone.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto';
import { EmailAuthService } from './email-auth.service';
import { PasswordResetService } from './password-reset.service';
import { PhoneAuthService } from './phone-auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly phoneAuthService: PhoneAuthService,
    private readonly emailAuthService: EmailAuthService,
    private readonly passwordResetService: PasswordResetService,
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
  @ApiResponse({
    status: 503,
    description: 'WhatsApp no está configurado, o los códigos van al correo',
  })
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

  @Public()
  // Le escribe a cualquier correo y los envíos del día se acaban.
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('email/code')
  @ApiOperation({
    summary: 'Envía por correo un código a quien reserva',
  })
  @ApiResponse({ status: 429, description: 'Pidió muchos códigos seguidos' })
  @ApiResponse({ status: 503, description: 'El correo no se pudo enviar' })
  sendEmailCode(@Body() { email }: EmailDto) {
    return this.emailAuthService.sendCode(email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('email/verify')
  @ApiOperation({ summary: 'Entra con el correo y el código recibido' })
  @ApiResponse({ status: 401, description: 'Código incorrecto o vencido' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.emailAuthService.verify(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('password/code')
  @ApiOperation({
    summary: 'Envía por correo un código para cambiar la contraseña',
  })
  @ApiResponse({
    status: 200,
    description:
      'La misma respuesta si el correo no tiene cuenta. En pruebas y sin correo configurado, trae el código',
  })
  @ApiResponse({ status: 429, description: 'Pidió muchos códigos seguidos' })
  @ApiResponse({ status: 503, description: 'El correo no se pudo enviar' })
  sendPasswordCode(@Body() { email }: ForgotPasswordDto) {
    return this.passwordResetService.sendCode(email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('password/reset')
  @ApiOperation({ summary: 'Cambia la contraseña con el código y entra' })
  @ApiResponse({ status: 401, description: 'Código incorrecto o vencido' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.passwordResetService.reset(dto);
  }
}
