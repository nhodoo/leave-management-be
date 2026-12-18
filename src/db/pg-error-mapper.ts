import { Prisma } from '@prisma/client';
import { Conflict, Validation, NotFound } from '../errors/app-error';

export function mapPgError(error: unknown) {
  let code: unknown;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    code = error.code === 'P2010' ? error.meta?.code : error.code;
  } else if (error instanceof Prisma.PrismaClientUnknownRequestError) {
    // The Prisma 6 connector exposes PostgreSQL exclusion errors as text.
    code = /PostgresError \{ code: "([A-Z0-9]{5})"/.exec(error.message)?.[1];
  } else return;
  switch (code) {
    case 'P2025':
      return new NotFound();
    case '23P01':
      return new Conflict('Dates overlap an existing request', 'LEAVE_OVERLAP');
    case 'P2002':
    case '23505':
      return new Conflict('Duplicate value');
    case 'P2003':
    case '23503':
      return new Conflict('A related record exists or is missing');
    case 'P2004':
    case '23514':
    case '22003':
    case '22008':
      return new Validation();
  }
}
