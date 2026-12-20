import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateBudgetDto,
  CreateFinanceNamedDto,
  CreateTransactionDto,
  UpdateBudgetDto,
  UpdateFinanceNamedDto,
  UpdateTransactionDto,
  UpsertNetWorthDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';

function parseVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException('expectedVersion must be a positive integer');
  }
  return n;
}

@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('accounts') listAccounts(@CurrentUser() u: AuthenticatedUser) { return this.finance.listAccounts(u.userId); }
  @Post('accounts') @HttpCode(HttpStatus.CREATED) createAccount(@CurrentUser() u: AuthenticatedUser, @Body() dto: CreateFinanceNamedDto) { return this.finance.createAccount(u.userId, dto); }
  @Put('accounts/:id') updateAccount(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFinanceNamedDto) { return this.finance.updateAccount(u.userId, id, dto); }
  @Delete('accounts/:id') deleteAccount(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Query('expectedVersion') v?: string) { return this.finance.deleteAccount(u.userId, id, parseVersion(v)); }

  @Get('categories') listCategories(@CurrentUser() u: AuthenticatedUser) { return this.finance.listCategories(u.userId); }
  @Post('categories') @HttpCode(HttpStatus.CREATED) createCategory(@CurrentUser() u: AuthenticatedUser, @Body() dto: CreateFinanceNamedDto) { return this.finance.createCategory(u.userId, dto); }
  @Put('categories/:id') updateCategory(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFinanceNamedDto) { return this.finance.updateCategory(u.userId, id, dto); }
  @Delete('categories/:id') deleteCategory(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Query('expectedVersion') v?: string) { return this.finance.deleteCategory(u.userId, id, parseVersion(v)); }

  @Get('transactions') listTransactions(@CurrentUser() u: AuthenticatedUser, @Query('year') yr?: string) {
    const year = yr ? Number(yr) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1900 || year > 2200)) throw new BadRequestException('Invalid year');
    return this.finance.listTransactions(u.userId, year);
  }
  @Post('transactions') @HttpCode(HttpStatus.CREATED) createTransaction(@CurrentUser() u: AuthenticatedUser, @Body() dto: CreateTransactionDto) { return this.finance.createTransaction(u.userId, dto); }
  @Put('transactions/:id') updateTransaction(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTransactionDto) { return this.finance.updateTransaction(u.userId, id, dto); }
  @Delete('transactions/:id') deleteTransaction(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Query('expectedVersion') v?: string) { return this.finance.deleteTransaction(u.userId, id, parseVersion(v)); }

  @Get('budgets') listBudgets(@CurrentUser() u: AuthenticatedUser, @Query('periodKey') pk?: string) { return this.finance.listBudgets(u.userId, pk); }
  @Post('budgets') @HttpCode(HttpStatus.CREATED) createBudget(@CurrentUser() u: AuthenticatedUser, @Body() dto: CreateBudgetDto) { return this.finance.createBudget(u.userId, dto); }
  @Put('budgets/:id') updateBudget(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBudgetDto) { return this.finance.updateBudget(u.userId, id, dto); }
  @Delete('budgets/:id') deleteBudget(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Query('expectedVersion') v?: string) { return this.finance.deleteBudget(u.userId, id, parseVersion(v)); }

  @Get('net-worth') listNetWorth(@CurrentUser() u: AuthenticatedUser) { return this.finance.listNetWorth(u.userId); }
  @Put('net-worth/:periodKey') upsertNetWorth(@CurrentUser() u: AuthenticatedUser, @Param('periodKey') pk: string, @Body() dto: UpsertNetWorthDto) { return this.finance.upsertNetWorth(u.userId, pk, dto); }
  @Delete('net-worth/:id') deleteNetWorth(@CurrentUser() u: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Query('expectedVersion') v?: string) { return this.finance.deleteNetWorth(u.userId, id, parseVersion(v)); }
}
