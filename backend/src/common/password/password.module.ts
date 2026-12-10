import { Module } from '@nestjs/common';
import { PasswordService } from './password.service';

/** Importe nos módulos que gravam ou conferem senhas. */
@Module({
  providers: [PasswordService],
  exports: [PasswordService],
})
export class PasswordModule {}
