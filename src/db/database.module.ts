import { Module } from '@nestjs/common';
import { ENV, parseEnv } from '../config/env';
import { PrismaService, DB_SCHEMA } from './prisma.service';
@Module({
  providers: [
    { provide: ENV, useFactory: () => parseEnv(process.env) },
    { provide: DB_SCHEMA, useValue: 'public' },
    PrismaService,
  ],
  exports: [PrismaService, ENV],
})
export class DatabaseModule {}
