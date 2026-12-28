'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';

/**
 * En pantallas grandes el menú queda fijo a la izquierda y puede ocultarse con un botón.
 * En el celular se oculta y se abre como cajón con el botón de menú.
 */
export function SidebarShell({ children }: { children: React.ReactNode }) {
  const [abiertoMovil, setAbiertoMovil] = useState(false);
  const [ocultoDesktop, setOcultoDesktop] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setAbiertoMovil(false); // cerrar cajón móvil al navegar
  }, [pathname]);

  useEffect(() => {
    if (!abiertoMovil) return;
    const alTeclear = (e: KeyboardEvent) =>
      e.key === 'Escape' && setAbiertoMovil(false);
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abiertoMovil]);

  return (
    <>
      {/* Cabecera móvil */}
      <header className="lg:hidden fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between bg-[#A3161A] px-4 text-white shadow">
        <button
          type="button"
          onClick={() => setAbiertoMovil(true)}
          aria-label="Abrir menú"
          aria-expanded={abiertoMovil}
          className="rounded-lg p-2 hover:bg-[#7A1013] cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/dashboard" className="text-sm font-extrabold tracking-widest">
          BECATRACK
        </Link>
        <span className="w-9" />
      </header>

      {/* Botón discreto en la esquina inferior izquierda para reabrir el menú en escritorio sin pisar encabezados */}
      {ocultoDesktop && (
        <button
          type="button"
          onClick={() => setOcultoDesktop(false)}
          title="Mostrar menú lateral"
          aria-label="Mostrar menú lateral"
          className="hidden lg:inline-flex fixed left-4 bottom-4 z-40 items-center gap-1.5 rounded-full bg-[#A3161A] px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#7A1013] transition-colors cursor-pointer"
        >
          <PanelLeftOpen className="h-4 w-4" />
          <span>Menú</span>
        </button>
      )}

      {abiertoMovil && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity lg:hidden"
          onClick={() => setAbiertoMovil(false)}
          aria-hidden="true"
        />
      )}

      <aside
        role={abiertoMovil ? 'dialog' : undefined}
        aria-modal={abiertoMovil ? true : undefined}
        aria-label="Menú de navegación"
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform transition-[transform,width] duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:shrink-0 ${
          abiertoMovil ? 'translate-x-0' : '-translate-x-full'
        } ${
          ocultoDesktop
            ? 'lg:w-0 lg:-translate-x-full lg:overflow-hidden'
            : 'lg:w-72 lg:translate-x-0'
        }`}
      >
        {/* Cerrar en móvil */}
        <button
          type="button"
          onClick={() => setAbiertoMovil(false)}
          aria-label="Cerrar menú"
          className="lg:hidden absolute right-3 top-3 z-10 rounded-lg p-1.5 text-white hover:bg-[#7A1013] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Ocultar en escritorio */}
        {!ocultoDesktop && (
          <button
            type="button"
            onClick={() => setOcultoDesktop(true)}
            title="Ocultar menú lateral"
            aria-label="Ocultar menú lateral"
            className="hidden lg:inline-flex absolute right-3 top-3 z-10 items-center justify-center rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}

        {children}
      </aside>
    </>
  );
}

/** Enlace del menú que se resalta cuando corresponde a la página actual. */
export function NavLink({
  href,
  exacto = false,
  children,
}: {
  href: string;
  exacto?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const activo = exacto
    ? pathname === href
    : pathname === href || pathname.startsWith(href + '/');
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={activo ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 active:scale-[0.98] ${
        activo
          ? 'bg-white text-[#A3161A] font-semibold shadow-sm'
          : 'text-white/90 hover:bg-white/12 hover:text-white'
      }`}
    >
      {children}
    </Link>
  );
}
