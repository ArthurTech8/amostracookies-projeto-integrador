import { HttpStatus, Injectable, ParseUUIDPipe } from '@nestjs/common';

/**
 * Valida ids da rota. Id que não é UUID devolve 404 (e não 400): para quem chama,
 * um id malformado é só um recurso que não existe.
 * Use como classe (`@Param('id', ParseUuidPipe)`) para o Nest criar e reaproveitar a instância.
 */
@Injectable()
export class ParseUuidPipe extends ParseUUIDPipe {
  constructor() {
    super({ errorHttpStatusCode: HttpStatus.NOT_FOUND });
  }
}
