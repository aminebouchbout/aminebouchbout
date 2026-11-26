import { Injectable, Logger } from '@nestjs/common';

export const SMS_SENDER = Symbol('SMS_SENDER');

export interface SmsSender {
  send(phone: string, message: string): Promise<void>;
}

/**
 * Fournisseur de développement : le message s'affiche dans les logs du serveur.
 * En production, brancher un fournisseur réel (SMS ou WhatsApp Business) qui
 * implémente SmsSender, puis le choisir avec SMS_PROVIDER.
 */
@Injectable()
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  async send(phone: string, message: string): Promise<void> {
    const masked = phone.slice(0, 6) + '****' + phone.slice(-2);
    this.logger.log(`[dev] SMS vers ${masked} : ${message}`);
  }
}
