import { BadRequestException, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { detectImageMimeType, INVALID_IMAGE, MAX_IMAGE_BYTES } from './appearance-image';
import { AppearanceService } from './appearance.service';
import { AppearanceImageType, AppearanceTheme } from './entities/appearance-options.enum';
import { CompanyAppearance } from './entities/company-appearance.entity';

const PNG = Buffer.from('89504e470d0a1a0a0000000d', 'hex');
const COMPANY = 'company-a';

describe('detectImageMimeType', () => {
  it.each([
    ['PNG', PNG, 'image/png'],
    ['JPG', Buffer.from('ffd8ffe000104a464946', 'hex'), 'image/jpeg'],
    ['WebP', Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1'), 'image/webp'],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), null],
    ['HTML', Buffer.from('<script>alert(1)</script>'), null],
    ['outro RIFF (WAV)', Buffer.from('RIFF\x10\x00\x00\x00WAVEfmt ', 'latin1'), null],
    ['arquivo vazio', Buffer.alloc(0), null],
  ])('%s', (_label, content, expected) => {
    expect(detectImageMimeType(content)).toBe(expected);
  });
});

describe('AppearanceService', () => {
  let service: AppearanceService;
  const repository = { findOne: jest.fn(), upsert: jest.fn(), update: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.findOne.mockResolvedValue(null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        AppearanceService,
        { provide: getRepositoryToken(CompanyAppearance), useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(AppearanceService);
  });

  it('grava só os campos enviados, na empresa informada', async () => {
    await service.update(COMPANY, { theme: AppearanceTheme.Grape, primaryColor: undefined });
    expect(repository.upsert).toHaveBeenCalledWith(
      { companyId: COMPANY, theme: AppearanceTheme.Grape },
      ['companyId'],
    );
  });

  it('sem campos, não grava e devolve o visual padrão', async () => {
    const result = await service.update(COMPANY, {});
    expect(repository.upsert).not.toHaveBeenCalled();
    expect(result).toMatchObject({ theme: AppearanceTheme.Sweet, logoUpdatedAt: null });
  });

  it('o tema da empresa exige cor principal', async () => {
    await expect(service.update(COMPANY, { theme: AppearanceTheme.Custom })).rejects.toThrow(
      BadRequestException,
    );
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it('volta ao tema da empresa usando a cor já salva', async () => {
    repository.findOne.mockResolvedValue({ primaryColor: '#b95368' });
    await service.update(COMPANY, { theme: AppearanceTheme.Custom });
    expect(repository.upsert).toHaveBeenCalled();
  });

  it('grava a logo com o tipo descoberto pelo conteúdo', async () => {
    await service.saveImage(COMPANY, AppearanceImageType.Logo, PNG);
    expect(repository.upsert).toHaveBeenCalledWith(
      {
        companyId: COMPANY,
        logo: PNG,
        logoMimeType: 'image/png',
        logoUpdatedAt: expect.any(Date) as Date,
      },
      ['companyId'],
    );
  });

  it('cada tipo de imagem tem o próprio limite de tamanho', async () => {
    const content = Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES.logo)]);
    const logo = service.saveImage(COMPANY, AppearanceImageType.Logo, content);
    await expect(logo).rejects.toThrow(PayloadTooLargeException);
    await expect(logo).rejects.toThrow('A logo deve ter no máximo 300 KB.');
    await service.saveImage(COMPANY, AppearanceImageType.Cover, content);
    expect(repository.upsert).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sem arquivo', undefined],
    ['conteúdo que não é imagem', Buffer.from('<svg/>')],
  ])('recusa %s', async (_label, content) => {
    await expect(service.saveImage(COMPANY, AppearanceImageType.Logo, content)).rejects.toThrow(
      INVALID_IMAGE,
    );
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it('remover limpa só a imagem escolhida', async () => {
    await service.removeImage(COMPANY, AppearanceImageType.Cover);
    expect(repository.update).toHaveBeenCalledWith(
      { companyId: COMPANY },
      { cover: null, coverMimeType: null, coverUpdatedAt: null },
    );
  });

  it('imagem que não foi enviada devolve 404', async () => {
    await expect(service.findImage(COMPANY, AppearanceImageType.Logo)).rejects.toThrow(
      NotFoundException,
    );
  });
});
