import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { BarcodeQueryDto } from './dto/barcode-query.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { StockEntryDto } from './dto/stock-entry.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { ProductsService } from './products.service';

/** Catálogo e estoque da empresa do token. Admins e colaboradores. */
@ApiTags('products')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @Screens(UserScreen.Products, UserScreen.Sales, UserScreen.Dashboard, UserScreen.Reports)
  findAll(@CurrentUser() user: AuthUser): Promise<Product[]> {
    return this.productsService.findAll(requireCompanyId(user));
  }

  /**
   * Busca pelo código de barras (`?code=...`), usada pelo caixa e pelo cadastro por bipagem.
   * Valida o dígito verificador antes de consultar. Devolve também produtos inativos.
   * Declarada antes de `:id` para a rota não ser tratada como um id.
   */
  @Get('by-barcode')
  @Screens(UserScreen.Products, UserScreen.Sales, UserScreen.Dashboard, UserScreen.Reports)
  findByBarcode(@CurrentUser() user: AuthUser, @Query() query: BarcodeQueryDto): Promise<Product> {
    return this.productsService.findByBarcode(requireCompanyId(user), query.code);
  }

  @Get(':id')
  @Screens(UserScreen.Products, UserScreen.Sales, UserScreen.Dashboard, UserScreen.Reports)
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUuidPipe) id: string): Promise<Product> {
    return this.productsService.findOne(requireCompanyId(user), id);
  }

  @Post()
  @Screens(UserScreen.Products)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto): Promise<Product> {
    return this.productsService.create(requireCompanyId(user), dto);
  }

  @Patch(':id')
  @Screens(UserScreen.Products)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<Product> {
    return this.productsService.update(requireCompanyId(user), id, dto);
  }

  /** Desativa o produto (não apaga do banco). */
  @Delete(':id')
  @Screens(UserScreen.Products)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUuidPipe) id: string): Promise<Product> {
    return this.productsService.deactivate(requireCompanyId(user), id);
  }

  /** Entrada de estoque: soma `quantity` unidades ao produto. */
  @Post(':id/stock-entries')
  @Screens(UserScreen.Products)
  @HttpCode(HttpStatus.OK)
  addStock(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: StockEntryDto,
  ): Promise<Product> {
    return this.productsService.addStock(requireCompanyId(user), id, dto.quantity);
  }
}
