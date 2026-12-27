import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { StudentWithSchedulesDTO } from '../actions';

interface AvailableStudentsTableProps {
  estudiantes: StudentWithSchedulesDTO[];
  modo: 'disponibilidad' | 'antidisponibilidad';
  onStudentClick: (est: StudentWithSchedulesDTO) => void;
  hasSelectedDays?: boolean;
}

type SortKey = 'id' | 'promo' | 'nombre_completo' | 'correo' | 'contacto';

export default function AvailableStudentsTable({
  estudiantes,
  modo,
  onStudentClick,
  hasSelectedDays = true,
}: AvailableStudentsTableProps) {
  const [tableFilter, setTableFilter] = useState('');
  const [promoFilter, setPromoFilter] = useState<string[]>([]);
  const [isPromoDropdownOpen, setIsPromoDropdownOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: 'asc' | 'desc';
  } | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsPromoDropdownOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsPromoDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [setIsPromoDropdownOpen]);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1200);
    } catch {
      // Sin permiso de portapapeles en contexto no seguro; evita falso estado "Copiado".
    }
  };

  const requestSort = (key: SortKey) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (
      sortConfig &&
      sortConfig.key === key &&
      sortConfig.direction === 'asc'
    ) {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedAndFilteredResult = useMemo(() => {
    let result = [...estudiantes];

    if (tableFilter) {
      const lower = tableFilter.toLowerCase();
      result = result.filter(
        (e) =>
          e.nombre_completo.toLowerCase().includes(lower) ||
          String(e.id).toLowerCase().includes(lower) ||
          String(e.promo ?? '').toLowerCase().includes(lower) ||
          (e.correo && e.correo.toLowerCase().includes(lower)) ||
          (e.contacto && String(e.contacto).toLowerCase().includes(lower)),
      );
    }

    if (promoFilter.length > 0 && !promoFilter.includes('TODAS')) {
      result = result.filter((e) => promoFilter.includes(String(e.promo)));
    }

    if (sortConfig) {
      result.sort((a, b) => {
        const valA = String(a[sortConfig.key] ?? '');
        const valB = String(b[sortConfig.key] ?? '');

        if (sortConfig.key === 'id' || sortConfig.key === 'promo') {
          const numA = Number(valA);
          const numB = Number(valB);
          if (!isNaN(numA) && !isNaN(numB)) {
            return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
          }
        }

        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [estudiantes, sortConfig, tableFilter, promoFilter]);

  const promocionesDisponibles = useMemo(
    () =>
      Array.from(new Set(estudiantes.map((e) => String(e.promo ?? ''))))
        .filter(Boolean)
        .sort(),
    [estudiantes],
  );

  if (!hasSelectedDays) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-[#CCCCCC] bg-[#F7F7F7] px-5 py-4 text-center text-sm text-[#595959]">
        Selecciona uno o más <strong>días</strong> arriba para ver la
        disponibilidad en tiempo real automáticamente.
      </div>
    );
  }

  if (estudiantes.length === 0) {
    return (
      <div className="mt-5 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70">
        <h3 className="mb-4 text-base font-bold text-[#262626]">
          {modo === 'antidisponibilidad'
            ? 'Estudiantes NO disponibles'
            : 'Estudiantes disponibles'}{' '}
          (0)
        </h3>
        <p className="mt-3 p-4 text-center text-sm italic text-[#595959]">
          No se encontraron estudiantes para los filtros seleccionados.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70">
      <h3 className="mb-4 text-base font-bold text-[#262626]">
        {modo === 'antidisponibilidad'
          ? 'Estudiantes NO disponibles'
          : 'Estudiantes disponibles'}{' '}
        ({sortedAndFilteredResult.length})
      </h3>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <div className="flex flex-col">
          <label className="mb-1 text-xs font-bold text-[#262626]">
            Buscar en tabla
          </label>
          <input
            type="text"
            placeholder="Buscar..."
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
          />
        </div>
        <div className="relative flex min-w-[150px] flex-col">
          <label className="mb-1 text-xs font-bold text-[#262626]">
            Filtrar Promoción
          </label>
          <div className="relative w-full" ref={dropdownRef}>
            <button
              type="button"
              aria-expanded={isPromoDropdownOpen}
              aria-haspopup="listbox"
              className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-left text-[13px]"
              onClick={() => setIsPromoDropdownOpen(!isPromoDropdownOpen)}
            >
              <span className="truncate">
                {promoFilter.length === 0 || promoFilter.includes('TODAS')
                  ? 'Todas'
                  : promoFilter.length === 1
                    ? promoFilter[0]
                    : `${promoFilter.length} seleccionadas`}
              </span>
              <span
                className={`text-[10px] text-[#595959] transition-transform ${
                  isPromoDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                ▼
              </span>
            </button>
            <div
              className={`absolute left-0 top-full z-10 mt-1 max-h-[200px] w-full overflow-y-auto rounded-lg border border-[#CCCCCC] bg-white p-1.5 shadow-md ${
                isPromoDropdownOpen ? 'block' : 'hidden'
              }`}
            >
              <button
                type="button"
                className="mb-1 flex w-full cursor-pointer items-center border-b border-neutral-200 px-1.5 py-1.5 text-left text-[13px] font-bold hover:bg-[#A3161A]/5"
                onClick={() => {
                  setPromoFilter([]);
                }}
              >
                ☐ Todas
              </button>
              {promocionesDisponibles.map((p) => (
                <label
                  key={p}
                  className="flex cursor-pointer items-center px-1.5 py-1.5 text-[13px]"
                >
                  <input
                    type="checkbox"
                    className="mr-2 cursor-pointer"
                    checked={promoFilter.includes(p)}
                    onChange={(e) => {
                      let next = promoFilter.filter((x) => x !== 'TODAS');
                      if (e.target.checked) next.push(p);
                      else next = next.filter((x) => x !== p);
                      setPromoFilter(next);
                    }}
                  />
                  {p}
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mb-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#262626] transition-colors hover:bg-neutral-50 cursor-pointer"
          onClick={() =>
            setSelectedRows(new Set(sortedAndFilteredResult.map((e) => e.id)))
          }
        >
          Seleccionar todo
        </button>
        <button
          type="button"
          className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#262626] transition-colors hover:bg-neutral-50 cursor-pointer"
          onClick={() => setSelectedRows(new Set())}
        >
          Quitar selección
        </button>
        <button
          type="button"
          disabled={selectedRows.size === 0}
          className="rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#7A1013] disabled:opacity-40 cursor-pointer"
          onClick={() => {
            const sel = sortedAndFilteredResult.filter((e) =>
              selectedRows.has(e.id),
            );
            if (sel.length === 0) return;
            const text = ['Prom\tNombre\tDocumento\tCorreo\tContacto']
              .concat(
                sel.map(
                  (e) =>
                    `${e.promo}\t${e.nombre_completo}\t${e.id}\t${e.correo || ''}\t${e.contacto || ''}`,
                ),
              )
              .join('\n');
            handleCopy(text, 'selected');
          }}
        >
          {copiedId === 'selected'
            ? 'Copiado'
            : `Copiar seleccionados (${selectedRows.size})`}
        </button>
        <button
          type="button"
          className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#262626] transition-colors hover:bg-neutral-50 cursor-pointer"
          onClick={() => {
            const text = ['Prom\tNombre\tDocumento\tCorreo\tContacto']
              .concat(
                sortedAndFilteredResult.map(
                  (e) =>
                    `${e.promo}\t${e.nombre_completo}\t${e.id}\t${e.correo || ''}\t${e.contacto || ''}`,
                ),
              )
              .join('\n');
            handleCopy(text, 'all');
          }}
        >
          {copiedId === 'all' ? 'Copiado' : 'Copiar todo'}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="w-[34px] border-b-2 border-[#A3161A]/20 py-2 text-center text-[#7A1013]">
                <input
                  type="checkbox"
                  aria-label="Seleccionar todos los estudiantes"
                  checked={
                    selectedRows.size === sortedAndFilteredResult.length &&
                    sortedAndFilteredResult.length > 0
                  }
                  onChange={(e) => {
                    if (e.target.checked)
                      setSelectedRows(
                        new Set(sortedAndFilteredResult.map((x) => x.id)),
                      );
                    else setSelectedRows(new Set());
                  }}
                />
              </th>
              <th
                aria-sort={
                  sortConfig?.key === 'promo'
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]"
              >
                <button
                  type="button"
                  onClick={() => requestSort('promo')}
                  className="inline-flex cursor-pointer items-center gap-1 text-left font-bold text-[#7A1013] hover:text-[#A3161A]"
                >
                  Prom{' '}
                  {sortConfig?.key === 'promo'
                    ? sortConfig.direction === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th
                aria-sort={
                  sortConfig?.key === 'nombre_completo'
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]"
              >
                <button
                  type="button"
                  onClick={() => requestSort('nombre_completo')}
                  className="inline-flex cursor-pointer items-center gap-1 text-left font-bold text-[#7A1013] hover:text-[#A3161A]"
                >
                  Nombre{' '}
                  {sortConfig?.key === 'nombre_completo'
                    ? sortConfig.direction === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th
                aria-sort={
                  sortConfig?.key === 'id'
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]"
              >
                <button
                  type="button"
                  onClick={() => requestSort('id')}
                  className="inline-flex cursor-pointer items-center gap-1 text-left font-bold text-[#7A1013] hover:text-[#A3161A]"
                >
                  Documento{' '}
                  {sortConfig?.key === 'id'
                    ? sortConfig.direction === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th
                aria-sort={
                  sortConfig?.key === 'correo'
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]"
              >
                <button
                  type="button"
                  onClick={() => requestSort('correo')}
                  className="inline-flex cursor-pointer items-center gap-1 text-left font-bold text-[#7A1013] hover:text-[#A3161A]"
                >
                  Correo{' '}
                  {sortConfig?.key === 'correo'
                    ? sortConfig.direction === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th
                aria-sort={
                  sortConfig?.key === 'contacto'
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]"
              >
                <button
                  type="button"
                  onClick={() => requestSort('contacto')}
                  className="inline-flex cursor-pointer items-center gap-1 text-left font-bold text-[#7A1013] hover:text-[#A3161A]"
                >
                  Contacto{' '}
                  {sortConfig?.key === 'contacto'
                    ? sortConfig.direction === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th className="border-b-2 border-[#A3161A]/20 py-2 text-left text-[#7A1013]">
                Acción
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedAndFilteredResult.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="p-6 text-center italic text-[#595959]"
                >
                  No hay estudiantes que coincidan con la búsqueda interna.
                </td>
              </tr>
            ) : (
              sortedAndFilteredResult.map((est) => (
                <tr
                  className="cursor-pointer hover:bg-[#A3161A]/5"
                  key={est.id}
                  onClick={() => onStudentClick(est)}
                >
                  <td
                    className="border-b border-neutral-200 py-1.5 pr-2 text-center align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selectedRows.has(est.id)}
                      onChange={(e) => {
                        const next = new Set(selectedRows);
                        if (e.target.checked) next.add(est.id);
                        else next.delete(est.id);
                        setSelectedRows(next);
                      }}
                    />
                  </td>
                  <td className="border-b border-neutral-200 py-1.5 pr-2 align-middle">
                    <span className="inline-block whitespace-nowrap rounded-full bg-[#FCD116]/25 px-2 py-0.5 text-[11px] font-semibold text-[#262626]">
                      {est.promo}
                    </span>
                  </td>
                  <td className="border-b border-neutral-200 py-1.5 pr-2 align-middle font-medium text-[#262626]">
                    {est.nombre_completo}
                  </td>
                  <td className="border-b border-neutral-200 py-1.5 pr-2 align-middle">
                    {est.id}
                  </td>
                  <td className="border-b border-neutral-200 py-1.5 pr-2 align-middle">
                    {est.correo}
                  </td>
                  <td className="border-b border-neutral-200 py-1.5 pr-2 align-middle">
                    {est.contacto}
                  </td>
                  <td
                    className="border-b border-neutral-200 py-1.5 pr-2 align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="cursor-pointer rounded-md bg-[#A3161A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#7A1013]"
                      onClick={() =>
                        handleCopy(
                          `${est.promo}\t${est.nombre_completo}\t${est.id}\t${est.correo || ''}\t${est.contacto || ''}`,
                          est.id,
                        )
                      }
                    >
                      {copiedId === est.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
