import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CatalogModule } from '../catalog/catalog.module';
import { CurrentUser, OptionalAuth, Public } from '../common/auth';
import { PageQuery } from '../common/pagination';
import { CreateListingDto, ListingStatusDto, SearchListingsQuery, UpdateListingDto } from './listings.dto';
import { ListingsService } from './listings.service';

@Controller('v1')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get('listings')
  @OptionalAuth()
  search(@Query() q: SearchListingsQuery, @CurrentUser() user?: User) {
    return this.listings.search(q, user);
  }

  @Get('listings/mine')
  mine(@CurrentUser() user: User, @Query() q: PageQuery) {
    return this.listings.mine(user, q);
  }

  @Get('listings/:id')
  @Public()
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.listings.publicListing(id);
  }

  @Get('shops/:id/listings')
  @Public()
  byShop(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQuery) {
    return this.listings.byShop(id, q);
  }

  @Post('listings')
  create(@CurrentUser() user: User, @Body() dto: CreateListingDto) {
    return this.listings.create(user, dto);
  }

  @Patch('listings/:id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateListingDto) {
    return this.listings.update(user, id, dto);
  }

  @Patch('listings/:id/status')
  status(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ListingStatusDto) {
    return this.listings.setStatus(user, id, dto.status);
  }

  @Post('listings/:id/renew')
  @HttpCode(200)
  renew(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.listings.renew(user, id);
  }

  @Delete('listings/:id')
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.listings.remove(user, id);
  }
}

@Module({
  imports: [CatalogModule],
  controllers: [ListingsController],
  providers: [ListingsService],
  exports: [ListingsService],
})
export class ListingsModule {}
