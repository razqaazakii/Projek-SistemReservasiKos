import { z } from 'zod';
import { catatKejadian } from '@/lib/security-logger';
import { skemaId } from '@/lib/validations/api';

export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Hanya nama field yang dicatat, bukan nilainya. */
export function catatGalatInput(request: Request, status: number, fields: string[]) {
  return catatKejadian('input.validation_failed', { status_code: status, fields }, request);
}

export async function galatValidasi(error: z.ZodError, request: Request) {
  const { formErrors, fieldErrors } = error.flatten();
  await catatGalatInput(request, 422, Object.keys(fieldErrors));
  return problem(422, 'Unprocessable Content', {
    detail: formErrors[0] ?? 'Data tidak lolos validasi.',
    errors: fieldErrors,
  });
}

export async function bacaJson(request: Request) {
  try {
    return { ok: true as const, data: (await request.json()) as unknown };
  } catch {
    await catatGalatInput(request, 400, ['body']);
    const res = problem(400, 'Bad Request', {
      detail: 'Body harus JSON yang valid.',
    });
    return { ok: false as const, res };
  }
}

export async function bacaId(params: Promise<{ id: string }>) {
  const hasil = skemaId.safeParse((await params).id);
  return hasil.success ? hasil.data : null;
}
