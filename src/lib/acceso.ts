import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import type { Rol } from './permissions';
import { bloqueado, limpiarFallos, registrarFallo } from './limite-intentos';

export interface UsuarioAccesoContexto {
  id: string;
  name: string;
  email: string | null;
  rol: Rol;
  debeCambiarClave: boolean;
  tokenVersion: number;
  becarioId: string | null;
  dependenciaId: string | null;
}

export type ResultadoAcceso =
  | { ok: true; usuario: UsuarioAccesoContexto }
  | { ok: false; motivo: 'invalido' | 'bloqueado' | 'credenciales' };

export async function verificarAccesoConContexto(
  db: PrismaClient,
  identificador: string,
  password: string,
  ahora = Date.now(),
): Promise<ResultadoAcceso> {
  const login = identificador.trim();
  if (!login || !password) return { ok: false, motivo: 'invalido' };
  const clave = login.toLowerCase();

  if (await bloqueado(clave, ahora, db)) {
    return { ok: false, motivo: 'bloqueado' };
  }

  const usuario = await buscarUsuario(db, login, password);
  if (usuario) {
    await limpiarFallos(clave, db);
    return { ok: true, usuario };
  }

  await registrarFallo(clave, ahora, db);
  return { ok: false, motivo: 'credenciales' };
}

export async function verificarAcceso(
  db: PrismaClient,
  identificador: string,
  password: string,
) {
  const res = await verificarAccesoConContexto(db, identificador, password);
  if (!res.ok) return null;
  const { id, name, email, rol } = res.usuario;
  return { id, name, email, rol };
}

async function buscarUsuario(
  db: PrismaClient,
  login: string,
  password: string,
): Promise<UsuarioAccesoContexto | null> {
  const correo = { equals: login, mode: 'insensitive' as const };
  const filtro =
    login.toLowerCase() === 'admin'
      ? { rol: 'ADMIN' as const }
      : {
          OR: [
            { rol: 'BECARIO' as const, email: correo },
            { rol: 'DEPENDENCIA' as const, dependencia: { activa: true, email: correo } },
          ],
        };
  const candidatos = await db.usuario.findMany({
    where: { ...filtro, activo: true },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      passwordHash: true,
      debeCambiarClave: true,
      tokenVersion: true,
      becario: { select: { id: true } },
      dependencia: { select: { id: true, email: true } },
    },
  });
  if (candidatos.length === 0) return null;

  const hashesUnicos = Array.from(new Set(candidatos.map((u) => u.passwordHash)));
  const resultadosHash = new Map<string, boolean>(
    await Promise.all(
      hashesUnicos.map(
        async (hash) => [hash, await bcrypt.compare(password, hash)] as const,
      ),
    ),
  );
  const validos = candidatos.filter((u) => resultadosHash.get(u.passwordHash));
  if (validos.length !== 1) return null;
  const { id, nombre, email, rol, debeCambiarClave, tokenVersion, becario, dependencia } =
    validos[0];
  return {
    id,
    name: nombre,
    email: dependencia?.email ?? email,
    rol,
    debeCambiarClave,
    tokenVersion: tokenVersion ?? 1,
    becarioId: becario?.id ?? null,
    dependenciaId: dependencia?.id ?? null,
  };
}
