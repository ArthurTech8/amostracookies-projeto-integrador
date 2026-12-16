import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, type FindManyOptions } from 'typeorm';
import { BarcodeType } from '../products/entities/barcode-type.enum';
import { Product } from '../products/entities/product.entity';
import { LabelsService } from './labels.service';

const COMPANY_ID = 'company-a';
const CUPCAKE_ID = '11111111-1111-4111-8111-111111111111';
const BOLO_ID = '22222222-2222-4222-8222-222222222222';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return Object.assign(new Product(), {
    id: CUPCAKE_ID,
    companyId: COMPANY_ID,
    name: 'Cupcake',
    category: 'Cupcakes',
    barcode: '2000000000015',
    barcodeType: BarcodeType.Ean13,
    description: '',
    cost: 4.5,
    price: 8,
    stock: 10,
    minStock: 5,
    active: true,
    ...overrides,
  });
}

describe('LabelsService', () => {
  let service: LabelsService;
  const repository = { find: jest.fn<Promise<Product[]>, [FindManyOptions<Product>]>() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [LabelsService, { provide: getRepositoryToken(Product), useValue: repository }],
    }).compile();
    service = moduleRef.get(LabelsService);
  });

  it('busca os produtos só na empresa do token', async () => {
    repository.find.mockResolvedValue([makeProduct()]);

    await service.build(COMPANY_ID, { items: [{ productId: CUPCAKE_ID, quantity: 1 }] });

    expect(repository.find.mock.calls[0][0].where).toEqual({
      companyId: COMPANY_ID,
      id: In([CUPCAKE_ID]),
    });
  });

  it('gera o ZPL e o layout de cada produto, na ordem pedida, com o total de etiquetas', async () => {
    repository.find.mockResolvedValue([
      makeProduct(),
      makeProduct({
        id: BOLO_ID,
        name: 'Bolo de pote',
        price: 12.9,
        barcode: '7891000315507',
      }),
    ]);

    const sheet = await service.build(COMPANY_ID, {
      items: [
        { productId: BOLO_ID, quantity: 2 },
        { productId: CUPCAKE_ID, quantity: 5 },
      ],
    });

    expect(sheet).toMatchObject({
      dpi: 300,
      widthMm: 50,
      heightMm: 30,
      widthDots: 591,
      heightDots: 354,
      totalLabels: 7,
    });
    expect(sheet.labels.map((label) => [label.name, label.quantity])).toEqual([
      ['Bolo de pote', 2],
      ['Cupcake', 5],
    ]);
    expect(sheet.labels[0].layout.texts.at(-1)?.text).toBe('R$ 12,90');
    expect(sheet.zpl.match(/\^XA/g)).toHaveLength(2);
    expect(sheet.zpl).toContain('^FD789100031550^FS\n^PQ2');
    expect(sheet.zpl).toContain('^FD200000000001^FS\n^PQ5');
  });

  it('produto de outra empresa ou inexistente devolve 404', async () => {
    repository.find.mockResolvedValue([]);

    await expect(
      service.build(COMPANY_ID, { items: [{ productId: CUPCAKE_ID, quantity: 1 }] }),
    ).rejects.toThrow(new NotFoundException('Produto não encontrado.'));
  });

  it('recusa produto inativo', async () => {
    repository.find.mockResolvedValue([makeProduct({ active: false })]);

    await expect(
      service.build(COMPANY_ID, { items: [{ productId: CUPCAKE_ID, quantity: 1 }] }),
    ).rejects.toThrow(
      new BadRequestException(
        'O produto "Cupcake" está inativo. Reative-o antes de imprimir etiquetas.',
      ),
    );
  });

  it('aceita até 1.000 etiquetas por pedido', async () => {
    repository.find.mockResolvedValue([makeProduct(), makeProduct({ id: BOLO_ID })]);

    const sheet = await service.build(COMPANY_ID, {
      items: [
        { productId: CUPCAKE_ID, quantity: 500 },
        { productId: BOLO_ID, quantity: 500 },
      ],
    });

    expect(sheet.totalLabels).toBe(1000);
  });

  it('recusa mais de 1.000 etiquetas por pedido sem consultar o banco', async () => {
    await expect(
      service.build(COMPANY_ID, {
        items: [
          { productId: CUPCAKE_ID, quantity: 500 },
          { productId: BOLO_ID, quantity: 501 },
        ],
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'Imprima no máximo 1000 etiquetas de cada vez. Este pedido tem 1001.',
      ),
    );
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('recusa com 400 código que não cabe na etiqueta', async () => {
    repository.find.mockResolvedValue([
      makeProduct({ barcode: 'F'.repeat(30), barcodeType: BarcodeType.Code128 }),
    ]);

    await expect(
      service.build(COMPANY_ID, { items: [{ productId: CUPCAKE_ID, quantity: 1 }] }),
    ).rejects.toThrow(BadRequestException);
  });
});
