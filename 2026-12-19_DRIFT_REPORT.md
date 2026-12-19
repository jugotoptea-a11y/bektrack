# Drift Report — 2026-12-19

Comparación entre los documentos de diseño (`docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md`) y el estado actual del código en la rama `diseño` tras el pulido UI/UX y de barras de desplazamiento.

## docs/SDD.md

- `src/app/globals.css` ahora define estilos globales de barras de desplazamiento suaves (`::-webkit-scrollbar*`, `scrollbar-width: thin`), utilidades `.scrollbar-sidebar` y `.scrollbar-subtle`, `scroll-behavior: smooth` (con soporte `prefers-reduced-motion`), `scrollbar-gutter: stable`, `::selection` y `:focus-visible` institucionales; estos detalles de sistema visual no estaban especificados en `docs/SDD.md`.
- `src/components/layout/Sidebar.tsx`, `src/components/layout/SidebarShell.tsx`, `src/components/ui/BarraProgreso.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx` y `src/app/(dashboard)/dashboard/page.tsx` incorporan micro-interacciones (`active:scale`, hover lift, `tabular-nums`, `backdrop-blur-[2px]` en drawer móvil y anillos de foco) no documentadas previamente en el SDD.

## docs/PRD.md

- No drift detected.

## docs/ROADMAP.md

- No drift detected.
