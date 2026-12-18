import { readFileSync } from 'node:fs';
// Only call with constant file names from the repository.
export function sql(file: string) {
  return readFileSync('sql/' + file + '.sql', 'utf8');
}
