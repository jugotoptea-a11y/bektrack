'use client';

export type MensajeResultado =
  | string
  | { ok: boolean; mensaje: string }
  | null
  | undefined;

const PATRON_ERROR =
  /^(revisa|error|no se pudo|no hay|no encontr|no tiene|solo |debe|debes|selecciona|describe|indica|formato|supera|el correo|el nombre|el periodo|el archivo|la contraseña|los datos|código inválido|fecha inválida|datos inválidos|acceso denegado)/i;

function inferirExito(texto: string): boolean {
  const limpio = texto.trim();
  if (!limpio) return true;
  if (PATRON_ERROR.test(limpio)) return false;
  if (/\b(ya existe|ya está en uso|inválid[oa]s?|incorrect[oa]s?|error)\b/i.test(limpio)) {
    return false;
  }
  return true;
}

export function EstadoMensaje({
  mensaje,
  ok,
  variante = 'inline',
  className = '',
}: {
  mensaje: MensajeResultado;
  ok?: boolean;
  variante?: 'inline' | 'banner';
  className?: string;
}) {
  if (!mensaje) return null;

  const texto = typeof mensaje === 'string' ? mensaje : mensaje.mensaje;
  if (!texto) return null;

  const esExito =
    typeof mensaje === 'object'
      ? mensaje.ok
      : ok !== undefined
        ? ok
        : inferirExito(texto);

  if (variante === 'banner') {
    return (
      <div
        role={esExito ? 'status' : 'alert'}
        aria-live={esExito ? 'polite' : 'assertive'}
        className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
          esExito
            ? 'border-[#078930]/35 bg-[#078930]/10 text-[#078930]'
            : 'border-[#A3161A]/35 bg-[#A3161A]/10 text-[#A3161A]'
        } ${className}`}
      >
        {texto}
      </div>
    );
  }

  return (
    <p
      role={esExito ? 'status' : 'alert'}
      aria-live={esExito ? 'polite' : 'assertive'}
      className={`text-xs font-semibold ${
        esExito ? 'text-[#078930]' : 'text-[#A3161A]'
      } ${className}`}
    >
      {texto}
    </p>
  );
}
