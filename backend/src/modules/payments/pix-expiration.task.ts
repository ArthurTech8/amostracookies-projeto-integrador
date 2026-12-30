import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PixPaymentsService } from './pix-payments.service';

const INTERVAL_MS = 60 * 1000;

/** A cada minuto, encerra as cobranças Pix vencidas, mesmo com a tela do caixa fechada. */
@Injectable()
export class PixExpirationTask implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PixExpirationTask.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly pixPaymentsService: PixPaymentsService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async run(): Promise<void> {
    // Uma rodada lenta não pode se sobrepor à seguinte.
    if (this.running) return;
    this.running = true;
    try {
      await this.pixPaymentsService.closeExpired();
    } catch (error) {
      this.logger.error(`Falha ao encerrar cobranças vencidas: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
