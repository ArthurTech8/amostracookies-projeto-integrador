import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import {
  QueryFailedError,
  type DeepPartial,
  type EntityTarget,
  type FindManyOptions,
  type FindOneOptions,
} from 'typeorm';
import { Company } from '../companies/entities/company.entity';
import type { CreateProductDto } from './dto/create-product.dto';
import { BarcodeType } from './entities/barcode-type.enum';
import { MeasureUnit } from './entities/measure-unit.enum';
import { Product } from './entities/product.entity';
import { ProductsService } from './products.service';

const COMPANY_ID = 'company-a';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return Object.assign(new Product(), {
    id: 'product-1',
    companyId: COMPANY_ID,
    name: 'Cupcake',
    category: 'Cupcakes',
    measureUnit: MeasureUnit.Unit,
    barcode: '7891000315507',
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

/** Erro que o PostgreSQL devolve quando o índice único de código de barras é violado. */
function duplicateBarcodeError(): QueryFailedError {
  const driverError = Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint: 'UQ_products_company_barcode',
  });
  return new QueryFailedError('INSERT ...', [], driverError);
}

describe('ProductsService', () => {
  let service: ProductsService;

  /** Consulta do último código interno: registra os filtros e devolve `lastBarcode`. */
  const lastInternal: { lastBarcode: string | null; filters: unknown[][] } = {
    lastBarcode: null,
    filters: [],
  };

  interface FakeQueryBuilder {
    select(): FakeQueryBuilder;
    where(...args: unknown[]): FakeQueryBuilder;
    andWhere(...args: unknown[]): FakeQueryBuilder;
    getRawOne(): Promise<{ lastBarcode: string | null }>;
  }
  const queryBuilder: FakeQueryBuilder = {
    select: () => queryBuilder,
    where: (...args: unknown[]) => {
      lastInternal.filters.push(args);
      return queryBuilder;
    },
    andWhere: (...args: unknown[]) => {
      lastInternal.filters.push(args);
      return queryBuilder;
    },
    getRawOne: () => Promise.resolve({ lastBarcode: lastInternal.lastBarcode }),
  };

  const manager = {
    findOne: jest.fn<Promise<Product | Company | null>, [EntityTarget<unknown>, FindOneOptions]>(),
    create: jest.fn((_target: EntityTarget<Product>, data: DeepPartial<Product>) =>
      Object.assign(new Product(), data),
    ),
    save: jest.fn((product: Product) => Promise.resolve(product)),
    exists: jest.fn<Promise<boolean>, [EntityTarget<unknown>, FindManyOptions]>(),
    createQueryBuilder: jest.fn((): FakeQueryBuilder => queryBuilder),
  };

  const repository = {
    find: jest.fn<Promise<Product[]>, [FindManyOptions<Product>]>(),
    findOne: jest.fn<Promise<Product | null>, [FindOneOptions<Product>]>(),
    save: jest.fn((product: Product) => Promise.resolve(product)),
    increment: jest.fn<Promise<unknown>, [Partial<Product>, string, number]>(),
    manager,
  };

  const dataSource = {
    transaction: jest.fn((work: (m: typeof manager) => Promise<unknown>) => work(manager)),
  };

  const dto: CreateProductDto = { name: 'Brigadeiro', category: 'Docinhos', cost: 0.8, price: 2.5 };

  beforeEach(async () => {
    jest.clearAllMocks();
    lastInternal.lastBarcode = null;
    lastInternal.filters = [];
    manager.findOne.mockResolvedValue(null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getRepositoryToken(Product), useValue: repository },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();
    service = moduleRef.get(ProductsService);
  });

  it('lista só os produtos da empresa do token', async () => {
    repository.find.mockResolvedValue([makeProduct()]);

    await service.findAll(COMPANY_ID);

    expect(repository.find.mock.calls[0][0].where).toEqual({ companyId: COMPANY_ID });
  });

  it('devolve 404 para produto de outra empresa', async () => {
    repository.findOne.mockResolvedValue(null);

    await expect(service.findOne(COMPANY_ID, 'produto-de-outra-empresa')).rejects.toThrow(
      NotFoundException,
    );
    expect(repository.findOne.mock.calls[0][0].where).toEqual({
      id: 'produto-de-outra-empresa',
      companyId: COMPANY_ID,
    });
  });

  it('cria o produto na empresa do token com valores padrão', async () => {
    const product = await service.create(COMPANY_ID, { ...dto, barcode: '7891000315507' });

    expect(product).toMatchObject({
      companyId: COMPANY_ID,
      description: '',
      stock: 0,
      minStock: 0,
      active: true,
    });
    expect(dataSource.transaction).toHaveBeenCalled();
  });

  it('altera só os campos enviados', async () => {
    repository.findOne.mockResolvedValue(makeProduct());

    const product = await service.update(COMPANY_ID, 'product-1', { price: 9.5 });

    expect(product).toMatchObject({ price: 9.5, cost: 4.5, name: 'Cupcake' });
    expect(product.barcode).toBe('7891000315507');
  });

  it('excluir desativa o produto em vez de apagar', async () => {
    repository.findOne.mockResolvedValue(makeProduct());

    const product = await service.deactivate(COMPANY_ID, 'product-1');

    expect(product.active).toBe(false);
    expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ active: false }));
  });

  it('entrada de estoque soma de forma atômica, filtrando pela empresa', async () => {
    repository.findOne
      .mockResolvedValueOnce(makeProduct({ stock: 10 }))
      .mockResolvedValueOnce(makeProduct({ stock: 13 }));

    const product = await service.addStock(COMPANY_ID, 'product-1', 3);

    expect(repository.increment).toHaveBeenCalledWith(
      { id: 'product-1', companyId: COMPANY_ID },
      'stock',
      3,
    );
    expect(product.stock).toBe(13);
  });

  it('entrada de estoque em produto de outra empresa devolve 404', async () => {
    repository.findOne.mockResolvedValue(null);

    await expect(service.addStock(COMPANY_ID, 'x', 3)).rejects.toThrow(NotFoundException);
    expect(repository.increment).not.toHaveBeenCalled();
  });

  it('recusa entrada que passaria do estoque máximo', async () => {
    repository.findOne.mockResolvedValue(makeProduct({ stock: 999_999 }));

    await expect(service.addStock(COMPANY_ID, 'product-1', 5)).rejects.toThrow(BadRequestException);
  });

  describe('produto vendido por peso', () => {
    it('sem informar a unidade, cadastra por unidade', async () => {
      expect((await service.create(COMPANY_ID, dto)).measureUnit).toBe(MeasureUnit.Unit);
    });

    it('aceita estoque em gramas só quando é vendido por kg', async () => {
      const product = await service.create(COMPANY_ID, {
        ...dto,
        measureUnit: MeasureUnit.Kg,
        stock: 1.35,
      });

      expect(product).toMatchObject({ measureUnit: MeasureUnit.Kg, stock: 1.35 });
      await expect(service.create(COMPANY_ID, { ...dto, stock: 1.35 })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('troca a unidade enquanto o produto não tem vendas', async () => {
      repository.findOne.mockResolvedValue(makeProduct());
      manager.exists.mockResolvedValue(false);

      const product = await service.update(COMPANY_ID, 'product-1', {
        measureUnit: MeasureUnit.Kg,
      });

      expect(product.measureUnit).toBe(MeasureUnit.Kg);
    });

    it('não troca a unidade de um produto que já tem vendas', async () => {
      repository.findOne.mockResolvedValue(makeProduct());
      manager.exists.mockResolvedValue(true);

      await expect(
        service.update(COMPANY_ID, 'product-1', { measureUnit: MeasureUnit.Kg }),
      ).rejects.toThrow(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('recusa entrada de estoque quebrada em produto por unidade', async () => {
      repository.findOne.mockResolvedValue(makeProduct());

      await expect(service.addStock(COMPANY_ID, 'product-1', 0.5)).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.increment).not.toHaveBeenCalled();
    });
  });

  describe('código de barras no cadastro', () => {
    it('grava o código de fábrica com a simbologia identificada', async () => {
      const product = await service.create(COMPANY_ID, { ...dto, barcode: '96385074' });

      expect(product).toMatchObject({ barcode: '96385074', barcodeType: BarcodeType.Ean8 });
      expect(manager.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('grava UPC-A como EAN-13, com o zero na frente', async () => {
      const product = await service.create(COMPANY_ID, { ...dto, barcode: '036000291452' });

      expect(product).toMatchObject({
        barcode: '0036000291452',
        barcodeType: BarcodeType.Ean13,
      });
    });

    it('sem código, gera o primeiro EAN-13 interno da empresa travando a empresa', async () => {
      const product = await service.create(COMPANY_ID, dto);

      expect(product).toMatchObject({ barcode: '2000000000015', barcodeType: BarcodeType.Ean13 });
      expect(manager.findOne).toHaveBeenCalledWith(Company, {
        where: { id: COMPANY_ID },
        lock: { mode: 'pessimistic_write' },
      });
      expect(lastInternal.filters).toEqual([
        ['product.companyId = :companyId', { companyId: COMPANY_ID }],
        ['product.barcodeType = :type', { type: BarcodeType.Ean13 }],
        ['product.barcode LIKE :prefix', { prefix: '20%' }],
      ]);
    });

    it('sem código, continua a sequência interna da empresa', async () => {
      lastInternal.lastBarcode = '2000000000015';

      const product = await service.create(COMPANY_ID, dto);

      expect(product.barcode).toBe('2000000000022');
    });

    it('recusa com 409 código que já pertence a outro produto da empresa, dizendo qual', async () => {
      manager.findOne.mockResolvedValue(makeProduct({ id: 'outro', name: 'Bolo de pote' }));

      await expect(
        service.create(COMPANY_ID, { ...dto, barcode: '7891000315507' }),
      ).rejects.toThrow(
        new ConflictException(
          'O código de barras 7891000315507 já pertence ao produto "Bolo de pote".',
        ),
      );
      expect(manager.findOne.mock.calls[0][1].where).toEqual({
        companyId: COMPANY_ID,
        barcode: '7891000315507',
      });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('converte em 409 a violação do índice único (dois cadastros ao mesmo tempo)', async () => {
      manager.save.mockRejectedValueOnce(duplicateBarcodeError());

      await expect(
        service.create(COMPANY_ID, { ...dto, barcode: '7891000315507' }),
      ).rejects.toThrow(ConflictException);
    });

    it('recusa com 400 código com dígito verificador errado', async () => {
      await expect(
        service.create(COMPANY_ID, { ...dto, barcode: '7891000315508' }),
      ).rejects.toThrow(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('troca o código do produto quando o novo está livre', async () => {
      repository.findOne.mockResolvedValue(makeProduct());

      const product = await service.update(COMPANY_ID, 'product-1', { barcode: 'CX-0001' });

      expect(product).toMatchObject({ barcode: 'CX-0001', barcodeType: BarcodeType.Code128 });
    });

    it('aceita reenviar o mesmo código do próprio produto', async () => {
      repository.findOne.mockResolvedValue(makeProduct());
      manager.findOne.mockResolvedValue(makeProduct());

      const product = await service.update(COMPANY_ID, 'product-1', {
        barcode: '7891000315507',
      });

      expect(product.barcode).toBe('7891000315507');
    });

    it('não troca para um código que já é de outro produto', async () => {
      repository.findOne.mockResolvedValue(makeProduct());
      manager.findOne.mockResolvedValue(makeProduct({ id: 'outro', barcode: '96385074' }));

      await expect(
        service.update(COMPANY_ID, 'product-1', { barcode: '96385074' }),
      ).rejects.toThrow(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('findByBarcode', () => {
    it('busca pelo código normalizado, só na empresa do token', async () => {
      repository.findOne.mockResolvedValue(makeProduct({ barcode: '0036000291452' }));

      await service.findByBarcode(COMPANY_ID, ' 036000291452 ');

      expect(repository.findOne.mock.calls[0][0].where).toEqual({
        companyId: COMPANY_ID,
        barcode: '0036000291452',
      });
    });

    it('devolve 404 quando o código não está cadastrado na empresa', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findByBarcode(COMPANY_ID, '7891000315507')).rejects.toThrow(
        new NotFoundException('Nenhum produto cadastrado com este código de barras.'),
      );
    });

    it('não consulta o banco com código inválido', async () => {
      await expect(service.findByBarcode(COMPANY_ID, '7891000315508')).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.findOne).not.toHaveBeenCalled();
    });
  });
});
