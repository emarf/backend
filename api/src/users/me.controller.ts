import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { OrdersService } from '../orders/orders.service';
import { PublicUser } from './public-user';
import { UsersService } from './users.service';

@Controller('me')
export class MeController {
  constructor(
    private readonly usersService: UsersService,
    private readonly ordersService: OrdersService,
  ) {}

  @Get('/orders')
  async getUserOrders(@CurrentUser() user: PublicUser) {
    return await this.usersService.getUserOrders(user.id);
  }

  @Get('/orders/:id')
  async getUserOrder(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) orderId: number,
  ) {
    return await this.usersService.getUserOrder(user.id, orderId);
  }

  @Post('/orders/:id/cancel')
  @HttpCode(204)
  async cancelUserOrder(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) orderId: number,
  ) {
    await this.ordersService.cancelUserOrder(orderId, user.id);
  }
}
