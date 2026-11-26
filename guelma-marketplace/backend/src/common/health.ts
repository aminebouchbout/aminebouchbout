import { Controller, Get } from '@nestjs/common';
import { Public } from './auth';
import { PrismaService } from './prisma.service';

@Controller()
@Public()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Vérifié par la surveillance : l'API répond et la base est joignable. */
  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
