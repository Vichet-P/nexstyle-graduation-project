import { NavLink } from "react-router";
import { FiX } from "react-icons/fi";

const sidebarLinkClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
    isActive
      ? "bg-emerald-100 text-emerald-800 shadow-sm shadow-emerald-950/5"
      : "text-gray-600 hover:bg-emerald-50 hover:text-emerald-700"
  }`;

export default function Sidebar({
  title = "Dashboard",
  subtitle = "NexStyle",
  links = [],
  open = false,
  onClose,
}) {
  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity lg:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      />

      <aside
        className={`fixed left-0 top-0 z-50 flex h-screen w-72 flex-col border-r border-gray-200 bg-white transition-transform lg:sticky lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 shrink-0 items-center justify-between border-b border-gray-100 px-6">
          <div className="min-w-0">
            {subtitle ? (
              <p className="text-xs uppercase tracking-widest text-emerald-500">
                {subtitle}
              </p>
            ) : null}
            <h2 className="text-lg font-black text-gray-950">{title}</h2>
          </div>

          <button onClick={onClose} className="lg:hidden" aria-label="Close">
            <FiX className="text-2xl" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 [scrollbar-gutter:stable]">
          {links.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={sidebarLinkClass}
              >
                {({ isActive }) => (
                  <>
                    {Icon && <Icon className="h-5 w-5" />}
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {item.badge ? (
                      <span
                        className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-black ${
                          isActive
                            ? "bg-white text-emerald-700"
                            : "bg-red-500 text-white"
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
