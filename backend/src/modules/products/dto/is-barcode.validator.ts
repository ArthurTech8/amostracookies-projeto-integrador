import { registerDecorator, type ValidationOptions } from 'class-validator';
import { parseBarcode } from '../barcode';

/**
 * Valida um código de barras (EAN-13, EAN-8, UPC-A ou Code 128) com as regras de `parseBarcode`,
 * inclusive o dígito verificador. A mensagem de erro explica o problema encontrado.
 */
export function IsBarcode(options?: ValidationOptions): PropertyDecorator {
  return (object, propertyName) => {
    registerDecorator({
      name: 'isBarcode',
      target: object.constructor,
      propertyName: propertyName.toString(),
      options,
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && parseBarcode(value).ok;
        },
        defaultMessage(args): string {
          if (args?.value === null) {
            return 'O código de barras é obrigatório e não pode ser removido.';
          }
          if (typeof args?.value !== 'string') return 'O código de barras deve ser um texto.';
          const result = parseBarcode(args.value);
          return result.ok ? 'Código de barras inválido.' : result.error;
        },
      },
    });
  };
}
