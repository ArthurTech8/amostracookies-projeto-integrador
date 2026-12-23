import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppearanceController } from './appearance.controller';
import { AppearanceService } from './appearance.service';
import { CompanyAppearance } from './entities/company-appearance.entity';

@Module({
  imports: [TypeOrmModule.forFeature([CompanyAppearance])],
  controllers: [AppearanceController],
  providers: [AppearanceService],
})
export class AppearanceModule {}
