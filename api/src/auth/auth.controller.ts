import { REFRESH_COOKIE_OPTIONS } from './constants/index';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { PublicUser } from '../users/public-user';
import { AuthService } from './auth.service';
import {
  COOKIE_OPTIONS,
  REFRESH_TOKEN_TTL_MS,
  SESSION_TTL_MS,
} from './constants';
import { CurrentUser } from './current-user.decorator';
import { LoginDto, PasswordDto, RegisterDto } from './dto/auth.dto';
import { Public } from './public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('/register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('/login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, token } = await this.authService.login(dto);

    res.cookie('sid', token, { ...COOKIE_OPTIONS, maxAge: SESSION_TTL_MS });

    return user;
  }

  @Get('/me')
  me(@CurrentUser() user: PublicUser) {
    return user;
  }

  @Post('/password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: PublicUser,
    @Body() dto: PasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.changePassword(user.id, dto);

    res.clearCookie('sid', COOKIE_OPTIONS);
    res.clearCookie('refresh', REFRESH_COOKIE_OPTIONS);
  }

  @Public()
  @Post('/logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.sid;

    await this.authService.logout(token);

    res.clearCookie('sid', COOKIE_OPTIONS);
  }

  @Public()
  @Post('/token')
  @HttpCode(200)
  async token(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refreshToken, accessToken, expiresIn } =
      await this.authService.token(dto);

    res.cookie('refresh', refreshToken, REFRESH_COOKIE_OPTIONS);

    return {
      accessToken,
      expiresIn,
    };
  }

  @Public()
  @Post('/refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies.refresh;

    const {
      refreshToken: newRefreshToken,
      accessToken,
      expiresIn,
    } = await this.authService.refresh(refreshToken);

    res.cookie('refresh', newRefreshToken, REFRESH_COOKIE_OPTIONS);

    return {
      accessToken,
      expiresIn,
    };
  }
}
