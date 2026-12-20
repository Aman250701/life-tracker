import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type FinanceAccount,
  type FinanceBudget,
  type FinanceCategory,
  type FinanceNetWorthSnapshot,
  type FinanceTransaction,
} from '@prisma/client';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
  type FinanceAccountRecord,
  type FinanceBudgetRecord,
  type FinanceCategoryRecord,
  type FinanceNetWorthRecord,
  type FinanceTransactionRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateBudgetDto,
  CreateFinanceNamedDto,
  CreateTransactionDto,
  UpdateBudgetDto,
  UpdateFinanceNamedDto,
  UpdateTransactionDto,
  UpsertNetWorthDto,
} from './dto/finance.dto';

function toJson(v: unknown): Prisma.InputJsonValue {
  return v as Prisma.InputJsonValue;
}

export const serializeAccount = (r: FinanceAccount): FinanceAccountRecord => ({
  id: r.id, isArchived: r.isArchived,
  encryptedPayload: r.encryptedPayload as unknown as CiphertextEnvelopeV1,
  keyVersion: r.keyVersion, version: r.version, syncSeq: r.syncSeq.toString(),
  deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

export const serializeCategory = (r: FinanceCategory): FinanceCategoryRecord => ({
  id: r.id, isArchived: r.isArchived,
  encryptedPayload: r.encryptedPayload as unknown as CiphertextEnvelopeV1,
  keyVersion: r.keyVersion, version: r.version, syncSeq: r.syncSeq.toString(),
  deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

export const serializeTransaction = (r: FinanceTransaction): FinanceTransactionRecord => ({
  id: r.id, periodKey: r.periodKey, occurredYear: r.occurredYear, datePrecision: r.datePrecision,
  encryptedPayload: r.encryptedPayload as unknown as CiphertextEnvelopeV1,
  keyVersion: r.keyVersion, version: r.version, syncSeq: r.syncSeq.toString(),
  deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

export const serializeBudget = (r: FinanceBudget): FinanceBudgetRecord => ({
  id: r.id, periodKey: r.periodKey, occurredYear: r.occurredYear,
  encryptedPayload: r.encryptedPayload as unknown as CiphertextEnvelopeV1,
  keyVersion: r.keyVersion, version: r.version, syncSeq: r.syncSeq.toString(),
  deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

export const serializeNetWorth = (r: FinanceNetWorthSnapshot): FinanceNetWorthRecord => ({
  id: r.id, periodKey: r.periodKey, occurredYear: r.occurredYear,
  encryptedPayload: r.encryptedPayload as unknown as CiphertextEnvelopeV1,
  keyVersion: r.keyVersion, version: r.version, syncSeq: r.syncSeq.toString(),
  deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  // Accounts
  async listAccounts(userId: string) {
    return (await this.prisma.financeAccount.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: 'asc' } })).map(serializeAccount);
  }
  async createAccount(userId: string, dto: CreateFinanceNamedDto) {
    try {
      return serializeAccount(await this.prisma.financeAccount.create({ data: { id: dto.id, userId, isArchived: dto.isArchived, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload) } }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Account ID already exists');
      throw e;
    }
  }
  async updateAccount(userId: string, id: string, dto: UpdateFinanceNamedDto) {
    const res = await this.prisma.financeAccount.updateMany({ where: { id, userId, version: dto.expectedVersion, deletedAt: null }, data: { isArchived: dto.isArchived, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeAccount.findFirst({ where: { id, userId } }), 'Account');
    return serializeAccount((await this.prisma.financeAccount.findFirst({ where: { id, userId } }))!);
  }
  async deleteAccount(userId: string, id: string, expectedVersion: number) {
    const res = await this.prisma.financeAccount.updateMany({ where: { id, userId, version: expectedVersion, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeAccount.findFirst({ where: { id, userId } }), 'Account');
    return serializeAccount((await this.prisma.financeAccount.findFirst({ where: { id, userId } }))!);
  }

  // Categories
  async listCategories(userId: string) {
    return (await this.prisma.financeCategory.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: 'asc' } })).map(serializeCategory);
  }
  async createCategory(userId: string, dto: CreateFinanceNamedDto) {
    try {
      return serializeCategory(await this.prisma.financeCategory.create({ data: { id: dto.id, userId, isArchived: dto.isArchived, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload) } }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Category ID already exists');
      throw e;
    }
  }
  async updateCategory(userId: string, id: string, dto: UpdateFinanceNamedDto) {
    const res = await this.prisma.financeCategory.updateMany({ where: { id, userId, version: dto.expectedVersion, deletedAt: null }, data: { isArchived: dto.isArchived, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeCategory.findFirst({ where: { id, userId } }), 'Category');
    return serializeCategory((await this.prisma.financeCategory.findFirst({ where: { id, userId } }))!);
  }
  async deleteCategory(userId: string, id: string, expectedVersion: number) {
    const res = await this.prisma.financeCategory.updateMany({ where: { id, userId, version: expectedVersion, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeCategory.findFirst({ where: { id, userId } }), 'Category');
    return serializeCategory((await this.prisma.financeCategory.findFirst({ where: { id, userId } }))!);
  }

  // Transactions
  async listTransactions(userId: string, year?: number) {
    return (await this.prisma.financeTransaction.findMany({
      where: { userId, deletedAt: null, ...(year !== undefined ? { occurredYear: year } : {}) },
      orderBy: [{ periodKey: 'desc' }, { createdAt: 'desc' }],
    })).map(serializeTransaction);
  }
  async createTransaction(userId: string, dto: CreateTransactionDto) {
    try {
      return serializeTransaction(await this.prisma.financeTransaction.create({ data: { id: dto.id, userId, periodKey: dto.periodKey, occurredYear: dto.occurredYear, datePrecision: dto.datePrecision, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload) } }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Transaction ID already exists');
      throw e;
    }
  }
  async updateTransaction(userId: string, id: string, dto: UpdateTransactionDto) {
    const res = await this.prisma.financeTransaction.updateMany({ where: { id, userId, version: dto.expectedVersion, deletedAt: null }, data: { periodKey: dto.periodKey, occurredYear: dto.occurredYear, datePrecision: dto.datePrecision, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeTransaction.findFirst({ where: { id, userId } }), 'Transaction');
    return serializeTransaction((await this.prisma.financeTransaction.findFirst({ where: { id, userId } }))!);
  }
  async deleteTransaction(userId: string, id: string, expectedVersion: number) {
    const res = await this.prisma.financeTransaction.updateMany({ where: { id, userId, version: expectedVersion, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeTransaction.findFirst({ where: { id, userId } }), 'Transaction');
    return serializeTransaction((await this.prisma.financeTransaction.findFirst({ where: { id, userId } }))!);
  }

  // Budgets
  async listBudgets(userId: string, periodKey?: string) {
    return (await this.prisma.financeBudget.findMany({ where: { userId, deletedAt: null, ...(periodKey ? { periodKey } : {}) }, orderBy: { periodKey: 'desc' } })).map(serializeBudget);
  }
  async createBudget(userId: string, dto: CreateBudgetDto) {
    return serializeBudget(await this.prisma.financeBudget.create({ data: { id: dto.id, userId, periodKey: dto.periodKey, occurredYear: dto.occurredYear, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload) } }));
  }
  async updateBudget(userId: string, id: string, dto: UpdateBudgetDto) {
    const res = await this.prisma.financeBudget.updateMany({ where: { id, userId, version: dto.expectedVersion, deletedAt: null }, data: { periodKey: dto.periodKey, occurredYear: dto.occurredYear, keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeBudget.findFirst({ where: { id, userId } }), 'Budget');
    return serializeBudget((await this.prisma.financeBudget.findFirst({ where: { id, userId } }))!);
  }
  async deleteBudget(userId: string, id: string, expectedVersion: number) {
    const res = await this.prisma.financeBudget.updateMany({ where: { id, userId, version: expectedVersion, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeBudget.findFirst({ where: { id, userId } }), 'Budget');
    return serializeBudget((await this.prisma.financeBudget.findFirst({ where: { id, userId } }))!);
  }

  // Net worth snapshots
  async listNetWorth(userId: string) {
    return (await this.prisma.financeNetWorthSnapshot.findMany({ where: { userId, deletedAt: null }, orderBy: { periodKey: 'asc' } })).map(serializeNetWorth);
  }
  async upsertNetWorth(userId: string, periodKey: string, dto: UpsertNetWorthDto) {
    if (!PERIOD_KEY_PATTERNS.month.test(periodKey)) {
      throw new BadRequestException('periodKey must be YYYY-MM');
    }
    const existing = await this.prisma.financeNetWorthSnapshot.findFirst({ where: { userId, periodKey, deletedAt: null } });
    if (!existing) {
      if (dto.expectedVersion !== undefined) throw new ConflictException('Snapshot changed in another session');
      return serializeNetWorth(await this.prisma.financeNetWorthSnapshot.create({ data: { id: dto.id, userId, periodKey, occurredYear: Number(periodKey.slice(0, 4)), keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload) } }));
    }
    if (dto.expectedVersion !== undefined && dto.expectedVersion !== existing.version) {
      throw new ConflictException({ message: 'Snapshot modified in another session', currentVersion: existing.version });
    }
    await this.prisma.financeNetWorthSnapshot.updateMany({ where: { id: existing.id, userId, version: existing.version, deletedAt: null }, data: { keyVersion: dto.keyVersion, encryptedPayload: toJson(dto.encryptedPayload), version: { increment: 1 } } });
    return serializeNetWorth((await this.prisma.financeNetWorthSnapshot.findFirst({ where: { id: existing.id, userId } }))!);
  }
  async deleteNetWorth(userId: string, id: string, expectedVersion: number) {
    const res = await this.prisma.financeNetWorthSnapshot.updateMany({ where: { id, userId, version: expectedVersion, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
    if (res.count !== 1) return this.throwUpdateError(await this.prisma.financeNetWorthSnapshot.findFirst({ where: { id, userId } }), 'Net worth snapshot');
    return serializeNetWorth((await this.prisma.financeNetWorthSnapshot.findFirst({ where: { id, userId } }))!);
  }

  private throwUpdateError(
    existing: { version: number; deletedAt: Date | null } | null,
    label: string,
  ): never {
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException(`${label} not found`);
    }
    throw new ConflictException({
      message: `${label} was modified in another session`,
      currentVersion: existing.version,
    });
  }
}
