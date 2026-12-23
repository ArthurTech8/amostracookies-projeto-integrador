import { ExpenseCategory } from '../../expenses/entities/expense-category.enum';
import { MeasureUnit } from '../../products/entities/measure-unit.enum';
import { PaymentMethod } from '../../sales/entities/payment-method.enum';

/** Totais do período. Valores em reais, com 2 casas decimais. */
export class ReportSummaryDto {
  /** Primeiro dia do período (`AAAA-MM-DD`). */
  from!: string;

  /** Último dia do período (`AAAA-MM-DD`). */
  to!: string;

  /** Quantidade de vendas. */
  salesCount!: number;

  /** Unidades vendidas, somando os itens vendidos por unidade. */
  unitsSold!: number;

  /** Peso vendido em kg, somando os itens vendidos por peso. */
  weightSold!: number;

  /** Soma dos itens das vendas, antes dos descontos. */
  grossSales!: number;

  /** Soma dos descontos concedidos. */
  discounts!: number;

  /** Faturamento: vendas menos descontos. */
  revenue!: number;

  /** Custo dos produtos vendidos, pelo custo registrado em cada venda. */
  costOfGoodsSold!: number;

  /** Faturamento menos o custo dos produtos vendidos. */
  grossProfit!: number;

  /** Soma das despesas lançadas no período. */
  expenses!: number;

  /** Lucro bruto menos as despesas. */
  netProfit!: number;

  /** Faturamento dividido pela quantidade de vendas (0 se não houve vendas). */
  averageTicket!: number;
}

/** Vendas de um produto no período. */
export class ProductSalesReportItemDto {
  productId!: string;

  /** Nome atual do produto. */
  productName!: string;

  /** Unidade da quantidade: `unit` ou `kg`. */
  measureUnit!: MeasureUnit;

  /** Quantidade vendida, em unidades ou kg. */
  quantity!: number;

  /** Receita dos itens pelo preço de venda, antes dos descontos (o desconto é da venda inteira). */
  revenue!: number;

  /** Custo dos itens vendidos. */
  cost!: number;

  /** Receita menos custo. */
  profit!: number;
}

/** Despesas de uma categoria no período. */
export class ExpenseCategoryReportItemDto {
  category!: ExpenseCategory;

  /** Quantidade de lançamentos. */
  count!: number;

  /** Soma dos valores. */
  total!: number;
}

/** Vendas de uma forma de pagamento no período. */
export class PaymentMethodReportItemDto {
  paymentMethod!: PaymentMethod;

  /** Quantidade de vendas. */
  salesCount!: number;

  /** Faturamento (com desconto). */
  total!: number;
}

/** Situação atual de um produto ativo no estoque. */
export class StockReportItemDto {
  productId!: string;
  name!: string;
  category!: string;

  /** Unidade do estoque: `unit` ou `kg`. */
  measureUnit!: MeasureUnit;

  /** Quantidade disponível, em unidades ou kg. */
  stock!: number;

  /** Estoque mínimo cadastrado. */
  minStock!: number;

  /** Custo por unidade ou por kg. */
  cost!: number;

  /** Preço de venda por unidade ou por kg. */
  price!: number;

  /** Custo do estoque parado: custo × quantidade. */
  stockCost!: number;

  /** Verdadeiro quando o estoque está igual ou abaixo do mínimo. */
  belowMinimum!: boolean;
}

/** Totais do relatório de estoque. */
export class StockReportTotalsDto {
  /** Quantidade de produtos ativos. */
  products!: number;

  /** Unidades em estoque, somando os produtos vendidos por unidade. */
  units!: number;

  /** Peso em estoque (kg), somando os produtos vendidos por peso. */
  weight!: number;

  /** Custo total do estoque. */
  stockCost!: number;

  /** Produtos com estoque igual ou abaixo do mínimo. */
  belowMinimum!: number;
}

/** Relatório de estoque: só produtos ativos, em ordem alfabética. */
export class StockReportDto {
  items!: StockReportItemDto[];
  totals!: StockReportTotalsDto;
}
