import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { LabelSheetDto } from './dto/label-sheet.dto';
import { PrintLabelsDto } from './dto/print-labels.dto';
import { LabelsService } from './labels.service';

/**
 * Etiquetas com código de barras (impressora térmica de 300 dpi). Admins e colaboradores
 * com a tela Produtos liberada, já que as etiquetas saem do cadastro de produtos.
 */
@ApiTags('labels')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('labels')
export class LabelsController {
  constructor(private readonly labelsService: LabelsService) {}

  /**
   * Gera as etiquetas dos produtos escolhidos: o ZPL para a impressora e o layout para a impressora virtual.
   * Não grava nada; responde 200.
   */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Screens(UserScreen.Products)
  build(@CurrentUser() user: AuthUser, @Body() dto: PrintLabelsDto): Promise<LabelSheetDto> {
    return this.labelsService.build(requireCompanyId(user), dto);
  }
}
