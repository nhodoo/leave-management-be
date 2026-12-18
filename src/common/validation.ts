import { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { Validation } from '../errors/app-error';

export class ZodPipe implements PipeTransform {
  constructor(private schema: z.ZodType) {}
  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success)
      throw new Validation(
        'Invalid input',
        result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      );
    return result.data;
  }
}
export const id = z.int().positive().max(2147483647);
export const idPipe = new ZodPipe(z.coerce.number().pipe(id));
export const year = z.coerce.number().int().min(1900).max(9998);
export const yearPipe = new ZodPipe(year);
export const days = z.int().nonnegative().max(2147483647);
export const pagination = {
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
