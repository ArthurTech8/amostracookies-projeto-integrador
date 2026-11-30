import { PartialType } from '@nestjs/swagger';
import { CreateExpenseDto } from './create-expense.dto';

/** Todos os campos são opcionais; só os enviados são alterados. */
export class UpdateExpenseDto extends PartialType(CreateExpenseDto) {}
