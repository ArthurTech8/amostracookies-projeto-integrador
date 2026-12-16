import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity';
import type { LabelDto, LabelSheetDto } from './dto/label-sheet.dto';
import { MAX_LABELS_PER_PRINT, type PrintLabelsDto } from './dto/print-labels.dto';
import {
  LABEL_DPI,
  LABEL_HEIGHT_DOTS,
  LABEL_HEIGHT_MM,
  LABEL_WIDTH_DOTS,
  LABEL_WIDTH_MM,
  LabelLayoutError,
  labelToZpl,
  layoutLabel,
} from './label-layout';

/** Etiquetas dos produtos da empresa do token. Só lê o cadastro: nada é gravado. */
@Injectable()
export class LabelsService {
  constructor(
    @InjectRepository(Product) private readonly productsRepository: Repository<Product>,
  ) {}

  async build(companyId: string, dto: PrintLabelsDto): Promise<LabelSheetDto> {
    // Conferido antes de consultar o banco: um pedido grande demais nem chega a ele.
    const totalLabels = dto.items.reduce((sum, item) => sum + item.quantity, 0);
    if (totalLabels > MAX_LABELS_PER_PRINT) {
      throw new BadRequestException(
        `Imprima no máximo ${MAX_LABELS_PER_PRINT} etiquetas de cada vez. Este pedido tem ${totalLabels}.`,
      );
    }

    const products = await this.productsRepository.find({
      where: { companyId, id: In(dto.items.map((item) => item.productId)) },
    });
    const byId = new Map(products.map((product) => [product.id, product]));

    const labels = dto.items.map((item): LabelDto => {
      // Produto de outra empresa é tratado como inexistente.
      const product = byId.get(item.productId);
      if (!product) throw new NotFoundException('Produto não encontrado.');
      if (!product.active) {
        throw new BadRequestException(
          `O produto "${product.name}" está inativo. Reative-o antes de imprimir etiquetas.`,
        );
      }
      return {
        productId: product.id,
        name: product.name,
        quantity: item.quantity,
        layout: this.layout(product),
      };
    });

    return {
      dpi: LABEL_DPI,
      widthMm: LABEL_WIDTH_MM,
      heightMm: LABEL_HEIGHT_MM,
      widthDots: LABEL_WIDTH_DOTS,
      heightDots: LABEL_HEIGHT_DOTS,
      totalLabels,
      zpl: labels.map((label) => labelToZpl(label.layout, label.quantity)).join('\n'),
      labels,
    };
  }

  private layout(product: Product): LabelDto['layout'] {
    try {
      return layoutLabel(product);
    } catch (error) {
      if (error instanceof LabelLayoutError) throw new BadRequestException(error.message);
      throw error;
    }
  }
}
