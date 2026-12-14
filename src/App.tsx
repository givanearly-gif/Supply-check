import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Menu, X } from 'lucide-react';
import {
  ActivityLogEntry,
  Delivery,
  DeliveryComparisonSummary,
  DeliveryItem,
  DeliveryLineInput,
  Discrepancy,
  DiscrepancyStatus,
  PageId,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
  SupplyCheckStore,
} from './types/supplycheck';
import { calculateExpectedOrderTotal, formatCurrency } from './utils/calculations';
import {
  createDemoSeedData,
  createEmptyStore,
  generateNextId,
  getTodayISO,
  loadStore,
  saveStore,
} from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardPage } from './pages/DashboardPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage';
import { DeliveryVerificationPage } from './pages/DeliveryVerificationPage';
import { DiscrepancyManagementPage } from './pages/DiscrepancyManagementPage';
import { ReportsPage } from './pages/ReportsPage';

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Overview of purchase orders, checked deliveries, and estimated losses',
  },
  suppliers: {
    title: 'Suppliers',
    subtitle: 'Manage supplier contact details and inspect supplier issue history',
  },
  'purchase-orders': {
    title: 'Purchase Orders',
    subtitle: 'Create and manage expected product orders before supplier deliveries arrive',
  },
  'delivery-verification': {
    title: 'Delivery Verification',
    subtitle: 'Compare actual received quantities and unit prices against original purchase orders',
  },
  discrepancies: {
    title: 'Discrepancy Management',
    subtitle: 'Track missing, damaged, overcharged, and extra items through resolution',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Supplier discrepancy history, financial loss breakdowns, and exportable reports',
  },
};

interface ToastNotification {
  id: number;
  type: 'success' | 'error';
  message: string;
}

export default function App() {
  const [store, setStore] = useState<SupplyCheckStore>(() => loadStore());
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verifyInitialPoId, setVerifyInitialPoId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [confirmAction, setConfirmAction] = useState<'reset-demo' | 'clear-all' | null>(null);

  // Sync every store update to browser Local Storage
  useEffect(() => {
    saveStore(store);
  }, [store]);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const createActivity = (
    prevLog: ActivityLogEntry[],
    message: string,
    category: ActivityLogEntry['category'],
    severity: ActivityLogEntry['severity']
  ): ActivityLogEntry => ({
    id: generateNextId(
      'ACT',
      prevLog.map((a) => a.id),
      4
    ),
    timestamp: new Date().toISOString(),
    date: getTodayISO(),
    message,
    category,
    severity,
  });

  // Supplier Handlers
  const handleSaveSupplier = (
    data: Omit<Supplier, 'supplier_id'>,
    editingId?: string
  ) => {
    setStore((prev) => {
      if (editingId) {
        const updatedSuppliers = prev.suppliers.map((s) =>
          s.supplier_id === editingId ? { ...s, ...data, is_demo: false } : s
        );
        const activity = createActivity(
          prev.activityLog,
          `Updated supplier "${data.name}" (${editingId})`,
          'supplier',
          'info'
        );
        return {
          ...prev,
          suppliers: updatedSuppliers,
          activityLog: [activity, ...prev.activityLog],
        };
      }

      const newId = generateNextId(
        'SUP',
        prev.suppliers.map((s) => s.supplier_id),
        3
      );
      const newSupplier: Supplier = {
        supplier_id: newId,
        ...data,
      };
      const activity = createActivity(
        prev.activityLog,
        `Added supplier "${data.name}" (${newId})`,
        'supplier',
        'info'
      );
      return {
        ...prev,
        suppliers: [...prev.suppliers, newSupplier],
        activityLog: [activity, ...prev.activityLog],
      };
    });
    notify('success', editingId ? 'Supplier updated successfully.' : 'Supplier added successfully.');
  };

  const handleDeleteSupplier = (supplierId: string) => {
    setStore((prev) => {
      const hasOrders = prev.purchaseOrders.some((po) => po.supplier_id === supplierId);
      if (hasOrders) {
        return prev;
      }
      const target = prev.suppliers.find((s) => s.supplier_id === supplierId);
      const activity = createActivity(
        prev.activityLog,
        `Deleted supplier "${target?.name || supplierId}"`,
        'supplier',
        'info'
      );
      return {
        ...prev,
        suppliers: prev.suppliers.filter((s) => s.supplier_id !== supplierId),
        activityLog: [activity, ...prev.activityLog],
      };
    });
    notify('success', 'Supplier deleted.');
  };

  // Purchase Order Handlers
  const handleSavePurchaseOrder = (
    data: {
      supplier_id: string;
      order_date: string;
      items: Array<{ product_name: string; expected_qty: number; expected_price: number }>;
    },
    editingPoId?: string
  ) => {
    const expectedTotal = calculateExpectedOrderTotal(data.items);

    setStore((prev) => {
      const supplierName =
        prev.suppliers.find((s) => s.supplier_id === data.supplier_id)?.name ||
        data.supplier_id;

      if (editingPoId) {
        const updatedOrders = prev.purchaseOrders.map((po) =>
          po.po_id === editingPoId
            ? {
                ...po,
                supplier_id: data.supplier_id,
                order_date: data.order_date,
                expected_total: expectedTotal,
                is_demo: false,
              }
            : po
        );
        const remainingItems = prev.purchaseOrderItems.filter(
          (item) => item.po_id !== editingPoId
        );
        const existingItemIds = remainingItems.map((i) => i.item_id);
        const newItems: PurchaseOrderItem[] = [];
        for (const row of data.items) {
          const itemId = generateNextId('POI', [...existingItemIds, ...newItems.map((n) => n.item_id)], 4);
          newItems.push({
            item_id: itemId,
            po_id: editingPoId,
            product_name: row.product_name,
            expected_qty: row.expected_qty,
            expected_price: row.expected_price,
          });
        }

        const activity = createActivity(
          prev.activityLog,
          `Updated purchase order ${editingPoId} for ${supplierName} (${formatCurrency(
            expectedTotal
          )})`,
          'order',
          'info'
        );

        return {
          ...prev,
          purchaseOrders: updatedOrders,
          purchaseOrderItems: [...remainingItems, ...newItems],
          activityLog: [activity, ...prev.activityLog],
        };
      }

      const poId = generateNextId(
        'PO',
        prev.purchaseOrders.map((po) => po.po_id),
        4
      );
      const newPo: PurchaseOrder = {
        po_id: poId,
        supplier_id: data.supplier_id,
        order_date: data.order_date,
        expected_total: expectedTotal,
        status: 'Open',
      };

      const existingItemIds = prev.purchaseOrderItems.map((i) => i.item_id);
      const newItems: PurchaseOrderItem[] = [];
      for (const row of data.items) {
        const itemId = generateNextId(
          'POI',
          [...existingItemIds, ...newItems.map((n) => n.item_id)],
          4
        );
        newItems.push({
          item_id: itemId,
          po_id: poId,
          product_name: row.product_name,
          expected_qty: row.expected_qty,
          expected_price: row.expected_price,
        });
      }

      const activity = createActivity(
        prev.activityLog,
        `Created purchase order ${poId} for ${supplierName} (${formatCurrency(expectedTotal)})`,
        'order',
        'info'
      );

      return {
        ...prev,
        purchaseOrders: [...prev.purchaseOrders, newPo],
        purchaseOrderItems: [...prev.purchaseOrderItems, ...newItems],
        activityLog: [activity, ...prev.activityLog],
      };
    });

    notify(
      'success',
      editingPoId
        ? `Purchase order ${editingPoId} updated.`
        : 'Purchase order created and saved.'
    );
  };

  const handleDeletePurchaseOrder = (poId: string) => {
    setStore((prev) => {
      const hasDeliveries = prev.deliveries.some((d) => d.po_id === poId);
      if (hasDeliveries) return prev;
      const activity = createActivity(
        prev.activityLog,
        `Deleted purchase order ${poId}`,
        'order',
        'info'
      );
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.filter((po) => po.po_id !== poId),
        purchaseOrderItems: prev.purchaseOrderItems.filter((item) => item.po_id !== poId),
        activityLog: [activity, ...prev.activityLog],
      };
    });
    notify('success', `Purchase order ${poId} deleted.`);
  };

  // Delivery Verification Handler
  const handleSaveDelivery = (payload: {
    po: PurchaseOrder;
    deliveryDate: string;
    isFinal: boolean;
    inputs: DeliveryLineInput[];
    comparison: DeliveryComparisonSummary;
  }): { deliveryId: string } => {
    const newDeliveryId = generateNextId(
      'DEL',
      store.deliveries.map((d) => d.delivery_id),
      4
    );

    setStore((prev) => {
      const deliveryId = generateNextId(
        'DEL',
        prev.deliveries.map((d) => d.delivery_id),
        4
      );
      const newDelivery: Delivery = {
        delivery_id: deliveryId,
        po_id: payload.po.po_id,
        delivery_date: payload.deliveryDate,
        is_final: payload.isFinal,
        actual_total: payload.comparison.actual_delivery_total,
        result: payload.comparison.result,
      };

      const existingDiIds = prev.deliveryItems.map((di) => di.delivery_item_id);
      const existingDiscIds = prev.discrepancies.map((disc) => disc.discrepancy_id);

      const newDeliveryItems: DeliveryItem[] = [];
      const newDiscrepancies: Discrepancy[] = [];

      payload.comparison.lines.forEach((line, idx) => {
        const input = payload.inputs[idx];
        const diId = generateNextId(
          'DI',
          [...existingDiIds, ...newDeliveryItems.map((x) => x.delivery_item_id)],
          4
        );
        newDeliveryItems.push({
          delivery_item_id: diId,
          delivery_id: deliveryId,
          item_id: input.is_unordered ? '' : input.item_id,
          product_name: line.product_name,
          received_qty: line.received_qty,
          damaged_qty: line.damaged_qty,
          actual_price: line.actual_price,
        });

        for (const draft of line.discrepancy_drafts) {
          const discId = generateNextId(
            'DISC',
            [...existingDiscIds, ...newDiscrepancies.map((x) => x.discrepancy_id)],
            4
          );
          newDiscrepancies.push({
            discrepancy_id: discId,
            delivery_id: deliveryId,
            delivery_item_id: diId,
            type: draft.type,
            quantity_affected: draft.quantity_affected,
            financial_impact: draft.financial_impact,
            potential_extra_charge: draft.potential_extra_charge,
            status: 'Pending',
            notes: '',
            date_created: payload.deliveryDate,
          });
        }
      });

      const updatedOrders = prev.purchaseOrders.map((po) =>
        po.po_id === payload.po.po_id
          ? {
              ...po,
              status: payload.isFinal ? ('Completed' as const) : ('Partially Received' as const),
            }
          : po
      );

      const discCount = newDiscrepancies.length;
      const activityMessage =
        discCount === 0
          ? `Delivery checked for ${payload.po.po_id} – Verified (no issues)`
          : `Delivery checked for ${payload.po.po_id} – ${discCount} ${
              discCount === 1 ? 'discrepancy' : 'discrepancies'
            } (${formatCurrency(payload.comparison.total_potential_loss)} est. loss)`;

      const activity = createActivity(
        prev.activityLog,
        activityMessage,
        'delivery',
        discCount === 0 ? 'success' : 'warning'
      );

      return {
        ...prev,
        purchaseOrders: updatedOrders,
        deliveries: [...prev.deliveries, newDelivery],
        deliveryItems: [...prev.deliveryItems, ...newDeliveryItems],
        discrepancies: [...prev.discrepancies, ...newDiscrepancies],
        activityLog: [activity, ...prev.activityLog],
      };
    });

    if (payload.comparison.result === 'Verified') {
      notify('success', `Delivery ${newDeliveryId} verified with no issues.`);
    } else {
      notify(
        'error',
        `Delivery ${newDeliveryId} saved with ${payload.comparison.discrepancy_count} discrepancies detected.`
      );
    }

    return { deliveryId: newDeliveryId };
  };

  // Discrepancy Update Handler
  const handleUpdateDiscrepancy = (
    discrepancyId: string,
    status: DiscrepancyStatus,
    notes: string
  ) => {
    const today = getTodayISO();
    setStore((prev) => {
      const target = prev.discrepancies.find((d) => d.discrepancy_id === discrepancyId);
      if (!target) return prev;

      const updatedDiscrepancies = prev.discrepancies.map((d) =>
        d.discrepancy_id === discrepancyId
          ? { ...d, status, notes, status_updated_at: today }
          : d
      );

      const di = prev.deliveryItems.find(
        (item) => item.delivery_item_id === target.delivery_item_id
      );
      const productLabel = di?.product_name || 'item';

      const activity = createActivity(
        prev.activityLog,
        `Discrepancy ${discrepancyId} (${productLabel}) updated to ${status}`,
        'discrepancy',
        status === 'Resolved' || status === 'Refunded' ? 'success' : 'info'
      );

      return {
        ...prev,
        discrepancies: updatedDiscrepancies,
        activityLog: [activity, ...prev.activityLog],
      };
    });
    notify('success', `Discrepancy ${discrepancyId} updated to ${status}.`);
  };

  const handleStartVerifyDelivery = (poId: string) => {
    setVerifyInitialPoId(poId);
    setActivePage('delivery-verification');
  };

  const unresolvedCount = useMemo(
    () =>
      store.discrepancies.filter(
        (d) => d.status === 'Pending' || d.status === 'Contacted Supplier'
      ).length,
    [store.discrepancies]
  );

  const openOrdersCount = useMemo(
    () => store.purchaseOrders.filter((po) => po.status !== 'Completed').length,
    [store.purchaseOrders]
  );

  const pageMeta = PAGE_META[activePage];

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--ice)' }}>
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        unresolvedCount={unresolvedCount}
        openOrdersCount={openOrdersCount}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onRequestResetDemo={() => setConfirmAction('reset-demo')}
        onRequestClearData={() => setConfirmAction('clear-all')}
      />

      <div className="flex-1 md:ml-[240px] flex flex-col min-w-0 print-full-width">
        {/* Top Page Title Bar */}
        <header
          className="sticky top-0 z-20 px-4 sm:px-8 py-4 border-b flex items-center justify-between gap-4 no-print"
          style={{
            backgroundColor: '#FFFFFF',
            borderColor: 'rgba(20, 44, 78, 0.1)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#142C4E] leading-tight truncate">
                {pageMeta.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#142C4E]/65 truncate">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs text-[#142C4E]/65">
            <span>Every Delivery Accounted For.</span>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto">
          {toast && (
            <div
              className="mb-6 sc-card p-4 flex items-center justify-between gap-3 no-print"
              role="status"
              style={{
                backgroundColor: toast.type === 'success' ? '#16A36A' : '#E94B55',
                color: '#FFFFFF',
                borderColor: 'transparent',
              }}
            >
              <div className="flex items-center gap-2.5 text-sm font-semibold">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-1 rounded hover:bg-white/20 cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              purchaseOrders={store.purchaseOrders}
              deliveries={store.deliveries}
              discrepancies={store.discrepancies}
              activityLog={store.activityLog}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'suppliers' && (
            <SuppliersPage
              suppliers={store.suppliers}
              purchaseOrders={store.purchaseOrders}
              deliveries={store.deliveries}
              discrepancies={store.discrepancies}
              onSaveSupplier={handleSaveSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onNotifyError={(msg) => notify('error', msg)}
            />
          )}

          {activePage === 'purchase-orders' && (
            <PurchaseOrdersPage
              suppliers={store.suppliers}
              purchaseOrders={store.purchaseOrders}
              purchaseOrderItems={store.purchaseOrderItems}
              deliveries={store.deliveries}
              onSavePurchaseOrder={handleSavePurchaseOrder}
              onDeletePurchaseOrder={handleDeletePurchaseOrder}
              onStartVerifyDelivery={handleStartVerifyDelivery}
              onNotifyError={(msg) => notify('error', msg)}
            />
          )}

          {activePage === 'delivery-verification' && (
            <DeliveryVerificationPage
              suppliers={store.suppliers}
              purchaseOrders={store.purchaseOrders}
              purchaseOrderItems={store.purchaseOrderItems}
              deliveries={store.deliveries}
              deliveryItems={store.deliveryItems}
              initialPoId={verifyInitialPoId}
              onClearInitialPoId={() => setVerifyInitialPoId(null)}
              onSaveDelivery={handleSaveDelivery}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'discrepancies' && (
            <DiscrepancyManagementPage
              discrepancies={store.discrepancies}
              deliveries={store.deliveries}
              deliveryItems={store.deliveryItems}
              purchaseOrders={store.purchaseOrders}
              purchaseOrderItems={store.purchaseOrderItems}
              suppliers={store.suppliers}
              onUpdateDiscrepancy={handleUpdateDiscrepancy}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              suppliers={store.suppliers}
              purchaseOrders={store.purchaseOrders}
              deliveries={store.deliveries}
              discrepancies={store.discrepancies}
              onNotifySuccess={(msg) => notify('success', msg)}
            />
          )}
        </main>
      </div>

      {/* Data Reset / Clear Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmAction !== null}
        title={confirmAction === 'reset-demo' ? 'Load Café Demonstration Data' : 'Clear All Records'}
        message={
          confirmAction === 'reset-demo'
            ? 'This will replace your current browser records with the café demonstration dataset (Coffee Bean Supplier, Fresh Milk Supplier, Baking Ingredients Supplier, sample POs, and deliveries).'
            : 'This will remove all suppliers, purchase orders, deliveries, discrepancies, and activity logs from this browser so you can start completely fresh.'
        }
        confirmLabel={confirmAction === 'reset-demo' ? 'Load Demo Data' : 'Clear All Records'}
        variant={confirmAction === 'reset-demo' ? 'primary' : 'danger'}
        onConfirm={() => {
          if (confirmAction === 'reset-demo') {
            setStore(createDemoSeedData());
            notify('success', 'Café demonstration data loaded.');
          } else {
            setStore(createEmptyStore());
            notify('success', 'All local records cleared.');
          }
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
