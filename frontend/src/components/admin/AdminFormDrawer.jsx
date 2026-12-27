import { X } from "lucide-react";

export default function AdminFormDrawer({
  children,
  eyebrow,
  onClose,
  open,
  title,
  widthClassName = "max-w-xl",
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-emerald-950/35 backdrop-blur-[2px]">
      <button
        type="button"
        className="hidden flex-1 lg:block"
        onClick={onClose}
        aria-label="Close panel"
      />

      <aside
        className={`h-full w-full ${widthClassName} overflow-y-auto bg-white p-4 shadow-2xl shadow-emerald-950/10 sm:p-5`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            {eyebrow ? (
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                {eyebrow}
              </p>
            ) : null}
            <h2 className="mt-1 text-xl font-black text-gray-950">{title}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-100 text-gray-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}
      </aside>
    </div>
  );
}
