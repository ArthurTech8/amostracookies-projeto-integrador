import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { MAX_UPLOAD_BYTES } from './appearance-image';
import type { AppearanceResponse } from './appearance-response';
import { AppearanceService, IMAGE_NOT_FOUND } from './appearance.service';
import { UpdateAppearanceDto } from './dto/update-appearance.dto';
import { AppearanceImageType } from './entities/appearance-options.enum';
import { UploadTooLargeFilter } from './upload-too-large.filter';

const imageTypePipe = new ParseEnumPipe(AppearanceImageType, {
  exceptionFactory: () => new NotFoundException(IMAGE_NOT_FOUND),
});

/**
 * Visual da empresa do token. Só admins alteram; a equipe toda vê as imagens.
 * O tema em uso chega junto com a empresa no login e em `/auth/me`.
 */
@ApiTags('appearance')
@ApiBearerAuth()
@Roles(UserRole.Admin)
@Controller('appearance')
export class AppearanceController {
  constructor(private readonly appearanceService: AppearanceService) {}

  @Patch()
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAppearanceDto,
  ): Promise<AppearanceResponse> {
    return this.appearanceService.update(requireCompanyId(user), dto);
  }

  /** Envia ou troca a imagem, no campo `file` (multipart). PNG, JPG ou WebP. */
  @Post('images/:type')
  @HttpCode(HttpStatus.OK)
  @UseFilters(UploadTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  saveImage(
    @CurrentUser() user: AuthUser,
    @Param('type', imageTypePipe) type: AppearanceImageType,
    @UploadedFile() file?: { buffer: Buffer },
  ): Promise<AppearanceResponse> {
    return this.appearanceService.saveImage(requireCompanyId(user), type, file?.buffer);
  }

  @Delete('images/:type')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('type', imageTypePipe) type: AppearanceImageType,
  ): Promise<void> {
    return this.appearanceService.removeImage(requireCompanyId(user), type);
  }

  /** `no-store`: a URL é a mesma para todas as empresas, então o navegador não pode guardar a imagem. */
  @Get('images/:type')
  @Roles(UserRole.Admin, UserRole.Staff)
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async findImage(
    @CurrentUser() user: AuthUser,
    @Param('type', imageTypePipe) type: AppearanceImageType,
  ): Promise<StreamableFile> {
    const image = await this.appearanceService.findImage(requireCompanyId(user), type);
    return new StreamableFile(image.content, { type: image.mimeType });
  }
}
