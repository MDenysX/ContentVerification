import { Outlet, Link, useLocation } from "react-router";
import {
  BarChart3,
  Image as ImageIcon,
  MessageSquare,
  AlertTriangle,
  FileText,
  Layers,
  Tags,
  CheckSquare,
  Package,
  Settings,
  ChevronDown,
  Upload,
  LayoutGrid,
  LayoutDashboard,
  PlusCircle,
} from "lucide-react";

export function Layout() {
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  const navItems = [
    { path: "/", icon: LayoutDashboard, label: "Дашборд" },
  ];

  const analysisItems = [
    { path: "/reviews", label: "Аналіз відгуків", icon: FileText},
    { path: '/reviews/upload', label: 'Завантажити відгуки', icon: Upload },
  ];

  const moderationItems = [
    { path: "/moderation", label: "Модерація", icon: Settings},
    { path: '/products', label: 'Каталог товарів', icon: Package },
    { path: '/products/upload', label: 'Додати товар', icon: PlusCircle },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-[#1a1a1a] text-white flex flex-col">
        {/* Logo */}
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-black" />
          </div>
          <div>
            <h1 className="text-sm">Аналіз товарів</h1>
            <p className="text-xs text-gray-400">Система моніторингу</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-6">
          {/* Main Nav */}
          <div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                    active
                      ? "bg-white text-black"
                      : "text-gray-300 hover:bg-gray-800"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-sm">{item.label}</span>
                </Link>
              );
            })}
          </div>

          {/* Analysis Section */}
          <div>
            <button className="flex items-center justify-between w-full px-3 py-2 text-xs text-gray-400 hover:text-white">
              <span>Модуль аналізу</span>
            </button>
            <div className="space-y-1 mt-2">
              {analysisItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      active
                        ? "text-white bg-gray-800"
                        : "text-gray-400 hover:text-white hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Moderation Section */}
          <div>
            <button className="flex items-center justify-between w-full px-3 py-2 text-xs text-gray-400 hover:text-white">
              <span>Управління</span>
            </button>
            <div className="space-y-1 mt-2">
              {moderationItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      active
                        ? "text-white bg-gray-800"
                        : "text-gray-400 hover:text-white hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
