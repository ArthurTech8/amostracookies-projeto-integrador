import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  detectImageMimeType,
  imageTooLargeMessage,
  INVALID_IMAGE,
  MAX_IMAGE_BYTES,
} from './appearance-image';
import { toAppearanceResponse, type AppearanceResponse } from './appearance-response';
import { UpdateAppearanceDto } from './dto/update-appearance.dto';
import { AppearanceImageType, AppearanceTheme } from './entities/appearance-options.enum';
import { CompanyAppearance } from './entities/company-appearance.entity';

export const IMAGE_NOT_FOUND = 'Imagem não encontrada.';

export interface AppearanceImage {
  content: Buffer;
  mimeType: string;
}

type ImageColumns = Pick<
  Partial<CompanyAppearance>,
  'logo' | 'logoMimeType' | 'logoUpdatedAt' | 'cover' | 'coverMimeType' | 'coverUpdatedAt'
>;

function imageColumns(type: AppearanceImageType, image: AppearanceImage | null): ImageColumns {
  const content = image?.content ?? null;
  const mimeType = image?.mimeType ?? null;
  const updatedAt = image ? new Date() : null;
  return type === AppearanceImageType.Logo
    ? { logo: content, logoMimeType: mimeType, logoUpdatedAt: updatedAt }
    : { cover: content, coverMimeType: mimeType, coverUpdatedAt: updatedAt };
}

@Injectable()
export class AppearanceService {
  constructor(
    @InjectRepository(CompanyAppearance)
    private readonly appearanceRepository: Repository<CompanyAppearance>,
  ) {}

  /** Grava só os campos enviados. */
  async update(companyId: string, dto: UpdateAppearanceDto): Promise<AppearanceResponse> {
    if (dto.theme === AppearanceTheme.Custom && !dto.primaryColor) {
      const current = await this.appearanceRepository.findOne({ where: { companyId } });
      if (!current?.primaryColor) {
        throw new BadRequestException('Escolha a cor principal para usar o tema da empresa.');
      }
    }
    return this.save(companyId, { ...dto });
  }

  async saveImage(
    companyId: string,
    type: AppearanceImageType,
    content: Buffer | undefined,
  ): Promise<AppearanceResponse> {
    if (!content) throw new BadRequestException(INVALID_IMAGE);
    if (content.length > MAX_IMAGE_BYTES[type]) {
      throw new PayloadTooLargeException(imageTooLargeMessage(type));
    }
    const mimeType = detectImageMimeType(content);
    if (!mimeType) throw new BadRequestException(INVALID_IMAGE);

    return this.save(companyId, imageColumns(type, { content, mimeType }));
  }

  /** Remover uma imagem que não existe não é erro. */
  async removeImage(companyId: string, type: AppearanceImageType): Promise<void> {
    await this.appearanceRepository.update({ companyId }, imageColumns(type, null));
  }

  async findImage(companyId: string, type: AppearanceImageType): Promise<AppearanceImage> {
    const isLogo = type === AppearanceImageType.Logo;
    const appearance = await this.appearanceRepository.findOne({
      where: { companyId },
      select: isLogo
        ? { companyId: true, logo: true, logoMimeType: true }
        : { companyId: true, cover: true, coverMimeType: true },
    });
    const content = isLogo ? appearance?.logo : appearance?.cover;
    const mimeType = isLogo ? appearance?.logoMimeType : appearance?.coverMimeType;
    if (!content || !mimeType) throw new NotFoundException(IMAGE_NOT_FOUND);
    return { content, mimeType };
  }

  /** Cria a linha da empresa no primeiro uso, em um só comando (seguro com dois envios juntos). */
  private async save(
    companyId: string,
    changes: Partial<CompanyAppearance>,
  ): Promise<AppearanceResponse> {
    const sent = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(sent).length > 0) {
      await this.appearanceRepository.upsert({ ...sent, companyId }, ['companyId']);
    }
    return toAppearanceResponse(await this.appearanceRepository.findOne({ where: { companyId } }));
  }
}
