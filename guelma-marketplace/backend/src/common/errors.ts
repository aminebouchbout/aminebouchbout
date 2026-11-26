import { HttpException, HttpStatus } from '@nestjs/common';

// Toutes les erreurs ont la même forme : { code, message }.
// L'application mobile traduit le code en arabe ou en français.
export function fail(status: HttpStatus, code: string, message: string): never {
  throw new HttpException({ code, message }, status);
}

export const notFound = (what = 'Ressource'): never =>
  fail(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} introuvable`);

export const forbidden = (message = 'Action non autorisée'): never =>
  fail(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
