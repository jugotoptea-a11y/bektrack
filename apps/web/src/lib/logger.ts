export type LogLevel = 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  route?: string;
  method?: string;
  userId?: string;
  rol?: string;
  status?: number;
  durationMs?: number;
  code?: string;
  [key: string]: unknown;
}

const CLAVES_SENSIBLES = /(password|clave|secret|token|authorization|cookie)/i;

function sanitizarValor(valor: unknown, clave?: string, incluirStack = false): unknown {
  if (clave && CLAVES_SENSIBLES.test(clave)) return '[REDACTED]';
  if (valor instanceof Error) {
    return {
      name: valor.name,
      message: valor.message,
      ...(incluirStack && valor.stack
        ? { stack: valor.stack.slice(0, 1500) }
        : {}),
    };
  }
  if (Array.isArray(valor)) {
    return valor.map((v) => sanitizarValor(v, undefined, incluirStack));
  }
  if (valor && typeof valor === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor)) {
      out[k] = sanitizarValor(v, k, incluirStack);
    }
    return out;
  }
  return valor;
}

export function logJson(level: LogLevel, event: string, context: LogContext = {}): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(sanitizarValor(context, undefined, level === 'error') as Record<string, unknown>),
  };
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}
