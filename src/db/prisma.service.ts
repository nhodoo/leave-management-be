import { Inject, Injectable, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { databaseUrl } from '../config/database-url';
import { ENV, type Env } from '../config/env';

export const DB_SCHEMA = Symbol('DB_SCHEMA');

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(@Inject(ENV) env: Env, @Inject(DB_SCHEMA) schema: string) {
    super({ datasourceUrl: databaseUrl(env, schema) });
  }
  async onModuleInit() {
    await this.$connect();
  }
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
