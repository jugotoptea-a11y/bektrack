import { ModalRutaProyecto } from '@/components/proyectos/ModalRutaProyecto';

export default function ModalProyectoNoEncontrado() {
  return (
    <ModalRutaProyecto titulo="Proyecto no disponible">
      <div className="rounded-xl border border-neutral-200 bg-white p-6 text-center space-y-2">
        <p className="text-base font-bold text-[#262626]">
          Proyecto no encontrado o sin permisos
        </p>
        <p className="text-sm text-[#595959]">
          Es posible que el proyecto haya sido archivado, eliminado o que no tengas acceso.
        </p>
      </div>
    </ModalRutaProyecto>
  );
}
