import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser, Public } from '../common/auth';
import { CreateShopDto, UpdateShopDto } from './shops.dto';
import { ShopsService } from './shops.service';

@Controller('v1/shops')
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  /** Devenir vendeur : créer sa boutique. */
  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateShopDto) {
    return this.shops.create(user, dto);
  }

  @Get('mine')
  mine(@CurrentUser() user: User) {
    return this.shops.mine(user);
  }

  @Get(':id')
  @Public()
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.shops.publicShop(id);
  }

  @Patch(':id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateShopDto) {
    return this.shops.update(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.shops.remove(user, id);
  }
}

@Module({ controllers: [ShopsController], providers: [ShopsService], exports: [ShopsService] })
export class ShopsModule {}
