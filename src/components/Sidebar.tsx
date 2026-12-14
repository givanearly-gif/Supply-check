import React from 'react';
import {
  AlertCircle,
  BarChart3,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PageId } from '../types/supplycheck';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  unresolvedCount: number;
  openOrdersCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onRequestResetDemo: () => void;
  onRequestClearData: () => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'suppliers', label: 'Suppliers', icon: Users },
  { id: 'purchase-orders', label: 'Purchase Orders', icon: FileText },
  { id: 'delivery-verification', label: 'Delivery Verification', icon: ClipboardCheck },
  { id: 'discrepancies', label: 'Discrepancy Management', icon: AlertCircle },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  unresolvedCount,
  openOrdersCount,
  isOpenMobile,
  onCloseMobile,
  onRequestResetDemo,
  onRequestClearData,
}) => {
  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div
      className="flex flex-col h-full w-[240px] text-white select-none"
      style={{ backgroundColor: 'var(--navy)' }}
    >
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 text-left focus:outline-none"
        >
          <div
            className="flex items-center justify-center w-9 h-9 rounded-lg shrink-0"
            style={{ backgroundColor: 'var(--blue)' }}
          >
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-white whitespace-nowrap">
              SupplyCheck
            </div>
            <div className="text-[11px] text-white/70 leading-tight">
              Purchase Verification
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const badgeValue =
            item.id === 'discrepancies' && unresolvedCount > 0
              ? unresolvedCount
              : item.id === 'delivery-verification' && openOrdersCount > 0
              ? openOrdersCount
              : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer"
              style={{
                backgroundColor: isActive ? 'var(--blue)' : 'transparent',
                color: isActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.82)',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                  e.currentTarget.style.color = '#FFFFFF';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.color = 'rgba(255, 255, 255, 0.82)';
                }
              }}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {badgeValue !== null && (
                <span
                  className="text-xs font-semibold px-1.5 py-0.5 rounded font-mono-num shrink-0"
                  style={{
                    backgroundColor:
                      item.id === 'discrepancies'
                        ? 'var(--red)'
                        : 'rgba(255, 255, 255, 0.16)',
                    color: '#FFFFFF',
                  }}
                >
                  {badgeValue}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1.5">
        <div className="px-2 pb-1 text-[11px] font-medium text-white/60">
          Browser Local Storage
        </div>
        <button
          type="button"
          onClick={() => {
            onRequestResetDemo();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Load Demo Data</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onRequestClearData();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Clear All Records</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block fixed inset-y-0 left-0 z-30 w-[240px] no-print">
        {sidebarContent}
      </aside>

      {isOpenMobile && (
        <div className="fixed inset-0 z-40 md:hidden flex no-print">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'rgba(20, 44, 78, 0.55)' }}
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
