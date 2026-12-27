import React, { Dispatch, SetStateAction, useEffect, useRef } from 'react';
import { DIAS, HORAS, toMin } from '../constants';
import type { StudentWithSchedulesDTO } from '../actions';
import { SelectorSimple } from '@/components/ui/SelectorSimple';

interface SearchFiltersProps {
  modo: 'disponibilidad' | 'antidisponibilidad';
  setModo: Dispatch<SetStateAction<'disponibilidad' | 'antidisponibilidad'>>;
  initPromociones: string[];
  selPromociones: string[];
  setSelPromociones: Dispatch<SetStateAction<string[]>>;
  estudiantes: StudentWithSchedulesDTO[];
  selEstudiantes: string[];
  setSelEstudiantes: Dispatch<SetStateAction<string[]>>;
  isDropdownOpen: boolean;
  setIsDropdownOpen: Dispatch<SetStateAction<boolean>>;
  selDias: string[];
  setSelDias: Dispatch<SetStateAction<string[]>>;
  intervalosGlobal: { inicio: string; fin: string };
  setIntervalosGlobal: Dispatch<
    SetStateAction<{ inicio: string; fin: string }>
  >;
  intervalosDia: Record<string, { inicio: string; fin: string }[]>;
  setIntervalosDia: Dispatch<
    SetStateAction<Record<string, { inicio: string; fin: string }[]>>
  >;
  handleBuscar?: (e?: React.FormEvent) => void;
}

const dayCheckboxLabelBase =
  'relative flex cursor-pointer items-center rounded-lg border-2 px-3 py-2 text-xs font-bold transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#A3161A]';

export default function SearchFilters({
  modo,
  setModo,
  initPromociones,
  selPromociones,
  setSelPromociones,
  estudiantes,
  selEstudiantes,
  setSelEstudiantes,
  isDropdownOpen,
  setIsDropdownOpen,
  selDias,
  setSelDias,
  intervalosGlobal,
  setIntervalosGlobal,
  intervalosDia,
  setIntervalosDia,
  handleBuscar,
}: SearchFiltersProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [setIsDropdownOpen]);

  const isTodasPromo =
    selPromociones.includes('TODAS') || selPromociones.length === 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleBuscar?.(e);
      }}
    >
      <label className="mb-1 mt-3 block text-xs font-bold text-[#262626]">
        Promoción{' '}
        <span className="font-normal text-[#595959]">
          (selecciona una o varias, o &quot;Todas&quot;)
        </span>
      </label>
      <div className="mb-3 grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2.5">
        <div className="relative">
          <input
            type="checkbox"
            id="promo-all"
            className="peer sr-only"
            checked={isTodasPromo}
            onChange={(e) =>
              setSelPromociones(e.target.checked ? ['TODAS'] : [])
            }
          />
          <label
            htmlFor="promo-all"
            className={`${dayCheckboxLabelBase} ${
              isTodasPromo
                ? 'border-[#A3161A] bg-[#A3161A] text-white shadow-sm'
                : 'border-[#CCCCCC]/70 bg-white text-[#595959] hover:border-[#A3161A]'
            }`}
          >
            ★ Todas
          </label>
        </div>
        {initPromociones.map((p, idx) => {
          const checked = selPromociones.includes(p);
          return (
            <div className="relative" key={p}>
              <input
                type="checkbox"
                id={`promo-${idx}`}
                className="peer sr-only"
                checked={checked}
                onChange={(e) => {
                  let next = selPromociones.filter((x) => x !== 'TODAS');
                  if (e.target.checked) next.push(p);
                  else next = next.filter((x) => x !== p);
                  next.sort(
                    (a, b) =>
                      initPromociones.indexOf(a) - initPromociones.indexOf(b),
                  );
                  setSelPromociones(next);
                }}
              />
              <label
                htmlFor={`promo-${idx}`}
                className={`${dayCheckboxLabelBase} ${
                  checked
                    ? 'border-[#A3161A] bg-[#A3161A] text-white shadow-sm'
                    : 'border-[#CCCCCC]/70 bg-white text-[#595959] hover:border-[#A3161A]'
                }`}
              >
                {p}
                {checked && (
                  <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#595959] text-[11px] font-bold text-white">
                    {selPromociones.indexOf(p) + 1}
                  </span>
                )}
              </label>
            </div>
          );
        })}
      </div>

      <label className="mb-1 mt-3 block text-xs font-bold text-[#262626]">
        Estudiante{' '}
        <span className="font-normal text-[#595959]">
          (selecciona uno o varios, o &quot;Todos&quot;)
        </span>
      </label>
      <div className="relative mb-3 w-full" ref={dropdownRef}>
        <button
          type="button"
          aria-expanded={isDropdownOpen}
          aria-haspopup="listbox"
          className="flex w-full cursor-pointer select-none items-center justify-between rounded-lg border border-[#A3161A]/20 bg-white px-3 py-2.5 text-left text-sm"
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
        >
          <span className="truncate">
            {selEstudiantes.length === 0 || selEstudiantes.includes('TODOS')
              ? '-- Todos --'
              : selEstudiantes.length === 1
                ? selEstudiantes[0]
                : `${selEstudiantes.length} estudiantes seleccionados`}
          </span>
          <span
            className={`text-[10px] text-[#595959] transition-transform ${
              isDropdownOpen ? 'rotate-180' : ''
            }`}
          >
            ▼
          </span>
        </button>
        <div
          className={`absolute left-0 right-0 top-full z-[100] mt-1 max-h-[250px] overflow-y-auto rounded-lg border border-[#A3161A]/20 bg-white p-1.5 shadow-md ${
            isDropdownOpen ? 'block' : 'hidden'
          }`}
        >
          <button
            type="button"
            className="mb-1 flex w-full cursor-pointer select-none items-center border-b-2 border-[#CCCCCC] px-2 py-2 text-left text-sm font-semibold text-[#262626] hover:bg-[#A3161A]/5"
            onClick={() => {
              setSelEstudiantes([]);
            }}
          >
            ☐ -- Todos --
          </button>
          {estudiantes.map((est) => (
            <label
              className="flex cursor-pointer items-center gap-2 px-2 py-2 text-sm font-medium hover:bg-[#A3161A]/5"
              key={est.nombre_completo}
            >
              <input
                type="checkbox"
                className="cursor-pointer"
                checked={selEstudiantes.includes(est.nombre_completo)}
                onChange={(e) => {
                  let next = selEstudiantes.filter((x) => x !== 'TODOS');
                  if (e.target.checked) next.push(est.nombre_completo);
                  else
                    next = next.filter((x) => x !== est.nombre_completo);
                  setSelEstudiantes(next);
                }}
              />
              {est.nombre_completo}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-xs font-bold text-[#262626]">
            Días
          </label>
          <div className="mb-3 grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2.5">
            {DIAS.map((d, idx) => {
              const checked = selDias.includes(d);
              return (
                <div className="relative" key={d}>
                  <input
                    type="checkbox"
                    id={`day-${idx}`}
                    className="peer sr-only"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const next = [...selDias, d];
                        next.sort((a, b) => DIAS.indexOf(a) - DIAS.indexOf(b));
                        setSelDias(next);
                      } else setSelDias(selDias.filter((x) => x !== d));
                    }}
                  />
                  <label
                    htmlFor={`day-${idx}`}
                    className={`${dayCheckboxLabelBase} ${
                      checked
                        ? 'border-[#A3161A] bg-[#A3161A] text-white shadow-sm'
                        : 'border-[#CCCCCC]/70 bg-white text-[#595959] hover:border-[#A3161A]'
                    }`}
                  >
                    {d}
                    {checked && (
                      <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#595959] text-[11px] font-bold text-white">
                        {selDias.indexOf(d) + 1}
                      </span>
                    )}
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selDias.length === 0 && (
        <div className="flex flex-wrap gap-4" id="forma-horarios-defecto">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-bold text-[#262626]">
              Hora inicio
            </label>
            <SelectorSimple
              ariaLabel="Hora inicio por defecto"
              value={intervalosGlobal.inicio}
              onChange={(val) =>
                setIntervalosGlobal({
                  ...intervalosGlobal,
                  inicio: val,
                })
              }
              opciones={[
                { value: '', label: '-- Usar por defecto --' },
                ...HORAS.map((h) => ({ value: h, label: h })),
              ]}
            />
          </div>
          <div className="min-w-[180px] flex-1">
            <label className="mb-1 block text-xs font-bold text-[#262626]">
              Hora fin
            </label>
            <SelectorSimple
              ariaLabel="Hora fin por defecto"
              value={intervalosGlobal.fin}
              onChange={(val) =>
                setIntervalosGlobal({
                  ...intervalosGlobal,
                  fin: val,
                })
              }
              opciones={[
                { value: '', label: '-- Usar por defecto --' },
                ...HORAS.filter((h) => {
                  const m = toMin(h) || 0;
                  const gIni = toMin(intervalosGlobal.inicio) || 0;
                  return !(intervalosGlobal.inicio && m <= gIni);
                }).map((h) => ({ value: h, label: h })),
              ]}
            />
          </div>
        </div>
      )}

      <div className="my-4">
        {selDias.map((d) => {
          const bloques = intervalosDia[d] || [{ inicio: '', fin: '' }];
          return bloques
            .map((bloque, bIdx) => {
              const isHoraDisabled = (h: string, isFin: boolean) => {
                const m = toMin(h);
                if (m === null) return false;

                if (isFin && bloque.inicio) {
                  const curIni = toMin(bloque.inicio);
                  if (curIni !== null && m <= curIni) return true;
                }

                for (let i = 0; i < bloques.length; i++) {
                  if (i === bIdx) continue;
                  const b = bloques[i];
                  if (!b.inicio || !b.fin) continue;
                  const bIni = toMin(b.inicio);
                  const bFin = toMin(b.fin);
                  if (bIni === null || bFin === null) continue;

                  if (!isFin) {
                    if (m >= bIni && m < bFin) return true;
                  } else {
                    if (m > bIni && m <= bFin) return true;
                    const curIni = toMin(bloque.inicio);
                    if (curIni !== null && curIni <= bIni && m > bIni) {
                      return true;
                    }
                  }
                }
                return false;
              };

              return (
                <div
                  className="relative mb-3 grid grid-cols-[150px_1fr_1fr] items-end gap-3 rounded-xl border border-[#A3161A]/15 border-l-4 border-l-[#A3161A] bg-white p-3 max-sm:grid-cols-1 max-sm:gap-2.5"
                  key={`${d}-${bIdx}`}
                >
                  <div className="text-sm font-bold text-[#262626]">
                    {bIdx === 0 ? (
                      <>
                        <span className="mr-1.5 inline-block h-6 w-6 rounded-full bg-[#595959] text-center text-xs leading-6 text-white">
                          {selDias.indexOf(d) + 1}
                        </span>
                        {d}
                      </>
                    ) : (
                      <>
                        <span className="invisible mr-1.5 inline-block h-6 w-6 rounded-full bg-[#595959] text-center text-xs leading-6 text-white" />
                        {d} (bloque {bIdx + 1})
                      </>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#262626]">
                      Hora inicio
                    </label>
                    <SelectorSimple
                      ariaLabel={`Hora inicio ${d}`}
                      value={bloque.inicio}
                      onChange={(val) => {
                        setIntervalosDia((prev) => {
                          const next = { ...prev };
                          next[d] = [
                            ...(prev[d] || [{ inicio: '', fin: '' }]),
                          ];
                          next[d][bIdx] = { ...next[d][bIdx], inicio: val };
                          return next;
                        });
                      }}
                      opciones={[
                        { value: '', label: '-- Usar por defecto --' },
                        ...HORAS.filter((h) => !isHoraDisabled(h, false)).map(
                          (h) => ({ value: h, label: h }),
                        ),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#262626]">
                      Hora fin
                    </label>
                    <SelectorSimple
                      ariaLabel={`Hora fin ${d}`}
                      value={bloque.fin}
                      onChange={(val) => {
                        setIntervalosDia((prev) => {
                          const next = { ...prev };
                          next[d] = [
                            ...(prev[d] || [{ inicio: '', fin: '' }]),
                          ];
                          next[d][bIdx] = { ...next[d][bIdx], fin: val };
                          return next;
                        });
                      }}
                      opciones={[
                        { value: '', label: '-- Usar por defecto --' },
                        ...HORAS.filter((h) => !isHoraDisabled(h, true)).map(
                          (h) => ({ value: h, label: h }),
                        ),
                      ]}
                    />
                  </div>
                  {bIdx > 0 && (
                    <button
                      type="button"
                      className="absolute right-2.5 top-2.5 cursor-pointer rounded-md bg-[#A3161A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#7A1013]"
                      onClick={() => {
                        setIntervalosDia((prev) => {
                          const next = { ...prev };
                          next[d] = [...prev[d]];
                          next[d].splice(bIdx, 1);
                          return next;
                        });
                      }}
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              );
            })
            .concat(
              <button
                type="button"
                key={`add-${d}`}
                className="mb-3 cursor-pointer rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013]"
                onClick={() => {
                  setIntervalosDia((prev) => {
                    const next = { ...prev };
                    next[d] = [...(prev[d] || [{ inicio: '', fin: '' }])];
                    next[d].push({ inicio: '', fin: '' });
                    return next;
                  });
                }}
              >
                + Añadir bloque horario para {d}
              </button>,
            );
        })}
      </div>

      <div className="my-4 flex flex-col items-center">
        <span className="mb-2.5 text-sm font-bold text-[#262626]">
          Modo de búsqueda
        </span>
        <div className="flex gap-1 rounded-full bg-[#F7F7F7] p-1 shadow-[inset_0_2px_6px_rgba(89,89,89,0.12)]">
          <div className="relative">
            <input
              type="radio"
              id="modo-disp"
              value="disponibilidad"
              className="peer sr-only"
              checked={modo === 'disponibilidad'}
              onChange={() => setModo('disponibilidad')}
            />
            <label
              htmlFor="modo-disp"
              className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 text-sm font-bold transition-colors max-sm:px-3 max-sm:py-2 max-sm:text-xs peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#A3161A] ${
                modo === 'disponibilidad'
                  ? 'bg-[#A3161A] text-white shadow-md'
                  : 'text-[#595959]'
              }`}
            >
              Disponibilidad
            </label>
          </div>
          <div className="relative">
            <input
              type="radio"
              id="modo-anti"
              value="antidisponibilidad"
              className="peer sr-only"
              checked={modo === 'antidisponibilidad'}
              onChange={() => setModo('antidisponibilidad')}
            />
            <label
              htmlFor="modo-anti"
              className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2 text-sm font-bold transition-colors max-sm:px-3 max-sm:py-2 max-sm:text-xs peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#A3161A] ${
                modo === 'antidisponibilidad'
                  ? 'bg-[#595959] text-white shadow-md'
                  : 'text-[#595959]'
              }`}
            >
              Antidisponibilidad
            </label>
          </div>
        </div>
      </div>
    </form>
  );
}
