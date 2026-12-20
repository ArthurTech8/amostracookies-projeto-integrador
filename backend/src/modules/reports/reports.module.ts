import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Expense } from '../expenses/entities/expense.entity';
import { Product } from '../products/entities/product.entity';
import { SaleItem } from '../sales/entities/sale-item.entity';
import { Sale } from '../sales/entities/sale.entity';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/** Relatórios somente leitura sobre vendas, despesas e estoque. Não tem tabela própria. */
@Module({
  imports: [TypeOrmModule.forFeature([Sale, SaleItem, Expense, Product])],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
