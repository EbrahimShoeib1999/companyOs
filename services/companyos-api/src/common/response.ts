export const ok = (data: unknown) => ({ ok: true, data });
export const fail = (code: string, message: string, details?: unknown) => ({
  ok: false,
  error: { code, message, details },
});
