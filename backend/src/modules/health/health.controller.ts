import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Public } from '../../common/decorators/public.decorator';

export interface HealthStatus {
  status: 'ok';
  database: 'up';
  timestamp: string;
}

/**
 * Verificação de saúde da API, usada pelo healthcheck do Docker no deploy.
 * Pública (sem token) e testa a conexão com o banco ativo no DATABASE_URL.
 */
@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  async check(): Promise<HealthStatus> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('Banco de dados indisponível');
    }
    return { status: 'ok', database: 'up', timestamp: new Date().toISOString() };
  }
}
