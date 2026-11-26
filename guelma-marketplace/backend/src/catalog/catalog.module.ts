import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { CategoryKind } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { Public } from '../common/auth';
import { presentCategory, presentCommune } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';

class CategoryQuery {
  @IsOptional()
  @IsEnum(CategoryKind)
  kind?: CategoryKind;
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async categories(kind?: CategoryKind) {
    const rows = await this.prisma.category.findMany({
      where: { active: true, ...(kind ? { kind } : {}) },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
    return rows.map(presentCategory);
  }

  /** Catégorie et ses sous-catégories actives, pour filtrer une recherche. */
  async categoryWithChildren(id: number): Promise<number[]> {
    const children = await this.prisma.category.findMany({
      where: { parentId: id, active: true },
      select: { id: true },
    });
    return [id, ...children.map((c) => c.id)];
  }

  async communes() {
    const rows = await this.prisma.commune.findMany({ orderBy: { nameFr: 'asc' } });
    return rows.map(presentCommune);
  }
}

@Controller('v1')
@Public()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories(@Query() q: CategoryQuery) {
    return this.catalog.categories(q.kind);
  }

  @Get('communes')
  communes() {
    return this.catalog.communes();
  }
}

@Module({ controllers: [CatalogController], providers: [CatalogService], exports: [CatalogService] })
export class CatalogModule {}
