import { IsEnum, IsOptional } from 'class-validator';
import { OptionalPeriodQueryDto } from '../../../common/dto/period-query.dto';
import { ExpenseStatus } from '../entities/expense-status.enum';

export class ListExpensesQueryDto extends OptionalPeriodQueryDto {
  /** Sem `status`, lista lançadas e agendadas. */
  @IsOptional()
  @IsEnum(ExpenseStatus, { message: 'A situação (status) deve ser scheduled ou posted.' })
  status?: ExpenseStatus;
}
