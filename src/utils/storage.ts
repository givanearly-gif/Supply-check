import {
  ActivityLogEntry,
  Delivery,
  DeliveryItem,
  Discrepancy,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
  SupplyCheckStore,
} from '../types/supplycheck';

const STORAGE_KEYS = {
  suppliers: 'supplycheck_suppliers',
  purchaseOrders: 'supplycheck_purchaseOrders',
  purchaseOrderItems: 'supplycheck_purchaseOrderItems',
  deliveries: 'supplycheck_deliveries',
  deliveryItems: 'supplycheck_deliveryItems',
  discrepancies: 'supplycheck_discrepancies',
  activityLog: 'supplycheck_activityLog',
  initialized: 'supplycheck_initialized',
};

export function createDemoSeedData(): SupplyCheckStore {
  const suppliers: Supplier[] = [
    {
      supplier_id: 'SUP-001',
      name: 'Coffee Bean Supplier (RoastCraft Co.)',
      contact_person: 'Elena Vance',
      phone: '(503) 555-0142',
      email: 'orders@roastcraft.example',
      address: '412 Harbor Roastery Way, Portland, OR',
      is_demo: true,
    },
    {
      supplier_id: 'SUP-002',
      name: 'Fresh Milk Supplier (Meadowbrook Dairy)',
      contact_person: 'Marcus Bell',
      phone: '(503) 555-0189',
      email: 'dispatch@meadowbrook.example',
      address: '890 Valley Pasture Rd, Salem, OR',
      is_demo: true,
    },
    {
      supplier_id: 'SUP-003',
      name: 'Baking Ingredients Supplier (Golden Mill)',
      contact_person: 'Claire Laurent',
      phone: '(503) 555-0164',
      email: 'supply@goldenmill.example',
      address: '155 Bakery Commons Ave, Eugene, OR',
      is_demo: true,
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      po_id: 'PO-0001',
      supplier_id: 'SUP-001',
      order_date: '2026-10-12',
      expected_total: 420.0,
      status: 'Completed',
      is_demo: true,
    },
    {
      po_id: 'PO-0002',
      supplier_id: 'SUP-002',
      order_date: '2026-11-05',
      expected_total: 230.0,
      status: 'Completed',
      is_demo: true,
    },
    {
      po_id: 'PO-0003',
      supplier_id: 'SUP-003',
      order_date: '2026-11-24',
      expected_total: 350.0,
      status: 'Completed',
      is_demo: true,
    },
    {
      po_id: 'PO-0004',
      supplier_id: 'SUP-001',
      order_date: '2026-12-10',
      expected_total: 360.0,
      status: 'Open',
      is_demo: true,
    },
  ];

  const purchaseOrderItems: PurchaseOrderItem[] = [
    // PO-0001 (Complete Verified Delivery)
    {
      item_id: 'POI-0001',
      po_id: 'PO-0001',
      product_name: 'Coffee beans (Espresso Blend 1kg)',
      expected_qty: 20,
      expected_price: 18.0,
    },
    {
      item_id: 'POI-0002',
      po_id: 'PO-0001',
      product_name: 'Chocolate powder (Dark Cocoa 1kg)',
      expected_qty: 6,
      expected_price: 10.0,
    },
    // PO-0002 (Damaged + Missing)
    {
      item_id: 'POI-0003',
      po_id: 'PO-0002',
      product_name: 'Fresh milk (Whole 2L Jug)',
      expected_qty: 40,
      expected_price: 4.0,
    },
    {
      item_id: 'POI-0004',
      po_id: 'PO-0002',
      product_name: 'Fresh milk (Oat Barista 1L)',
      expected_qty: 20,
      expected_price: 3.5,
    },
    // PO-0003 (Incorrect Price + Missing)
    {
      item_id: 'POI-0005',
      po_id: 'PO-0003',
      product_name: 'Flour (Pastry White 5kg)',
      expected_qty: 25,
      expected_price: 8.0,
    },
    {
      item_id: 'POI-0006',
      po_id: 'PO-0003',
      product_name: 'Sugar (Fine Cane 5kg)',
      expected_qty: 20,
      expected_price: 7.5,
    },
    // PO-0004 (Open PO ready for immediate delivery verification)
    {
      item_id: 'POI-0007',
      po_id: 'PO-0004',
      product_name: 'Coffee beans (Single Origin 1kg)',
      expected_qty: 15,
      expected_price: 20.0,
    },
    {
      item_id: 'POI-0008',
      po_id: 'PO-0004',
      product_name: 'Chocolate powder (Sweet Mocha 1kg)',
      expected_qty: 6,
      expected_price: 10.0,
    },
  ];

  const deliveries: Delivery[] = [
    {
      delivery_id: 'DEL-0001',
      po_id: 'PO-0001',
      delivery_date: '2026-10-14',
      is_final: true,
      actual_total: 420.0,
      result: 'Verified',
      is_demo: true,
    },
    {
      delivery_id: 'DEL-0002',
      po_id: 'PO-0002',
      delivery_date: '2026-11-06',
      is_final: true,
      actual_total: 216.0,
      result: 'Discrepancy Found',
      is_demo: true,
    },
    {
      delivery_id: 'DEL-0003',
      po_id: 'PO-0003',
      delivery_date: '2026-11-26',
      is_final: true,
      actual_total: 382.5,
      result: 'Discrepancy Found',
      is_demo: true,
    },
  ];

  const deliveryItems: DeliveryItem[] = [
    // DEL-0001: clean verified
    {
      delivery_item_id: 'DI-0001',
      delivery_id: 'DEL-0001',
      item_id: 'POI-0001',
      product_name: 'Coffee beans (Espresso Blend 1kg)',
      received_qty: 20,
      damaged_qty: 0,
      actual_price: 18.0,
    },
    {
      delivery_item_id: 'DI-0002',
      delivery_id: 'DEL-0001',
      item_id: 'POI-0002',
      product_name: 'Chocolate powder (Dark Cocoa 1kg)',
      received_qty: 6,
      damaged_qty: 0,
      actual_price: 10.0,
    },
    // DEL-0002: 38 received of 40 (2 missing), 3 damaged whole milk jugs; 18 received of 20 oat (2 missing)
    {
      delivery_item_id: 'DI-0003',
      delivery_id: 'DEL-0002',
      item_id: 'POI-0003',
      product_name: 'Fresh milk (Whole 2L Jug)',
      received_qty: 38,
      damaged_qty: 3,
      actual_price: 4.0,
    },
    {
      delivery_item_id: 'DI-0004',
      delivery_id: 'DEL-0002',
      item_id: 'POI-0004',
      product_name: 'Fresh milk (Oat Barista 1L)',
      received_qty: 18,
      damaged_qty: 0,
      actual_price: 3.5,
    },
    // DEL-0003: Flour 25 received @ $9.50 (overcharged $1.50/unit = $37.50); Sugar 19 received @ $7.50 (1 missing = $7.50)
    {
      delivery_item_id: 'DI-0005',
      delivery_id: 'DEL-0003',
      item_id: 'POI-0005',
      product_name: 'Flour (Pastry White 5kg)',
      received_qty: 25,
      damaged_qty: 0,
      actual_price: 9.5,
    },
    {
      delivery_item_id: 'DI-0006',
      delivery_id: 'DEL-0003',
      item_id: 'POI-0006',
      product_name: 'Sugar (Fine Cane 5kg)',
      received_qty: 19,
      damaged_qty: 0,
      actual_price: 7.5,
    },
  ];

  const discrepancies: Discrepancy[] = [
    {
      discrepancy_id: 'DISC-0001',
      delivery_id: 'DEL-0002',
      delivery_item_id: 'DI-0003',
      type: 'Missing',
      quantity_affected: 2,
      financial_impact: 8.0,
      status: 'Refunded',
      notes: 'Driver confirmed 2 jugs left at depot; credit issued on Nov 8.',
      date_created: '2026-11-06',
      status_updated_at: '2026-11-08',
      is_demo: true,
    },
    {
      discrepancy_id: 'DISC-0002',
      delivery_id: 'DEL-0002',
      delivery_item_id: 'DI-0003',
      type: 'Damaged',
      quantity_affected: 3,
      financial_impact: 12.0,
      status: 'Contacted Supplier',
      notes: 'Three 2L seals punctured in transit crate. Sent photos to Marcus.',
      date_created: '2026-11-06',
      status_updated_at: '2026-11-07',
      is_demo: true,
    },
    {
      discrepancy_id: 'DISC-0003',
      delivery_id: 'DEL-0002',
      delivery_item_id: 'DI-0004',
      type: 'Missing',
      quantity_affected: 2,
      financial_impact: 7.0,
      status: 'Resolved',
      notes: 'Supplier agreed to include 2 extra oat cartons on next regular run.',
      date_created: '2026-11-06',
      status_updated_at: '2026-11-09',
      is_demo: true,
    },
    {
      discrepancy_id: 'DISC-0004',
      delivery_id: 'DEL-0003',
      delivery_item_id: 'DI-0005',
      type: 'Price',
      quantity_affected: 25,
      financial_impact: 37.5,
      status: 'Pending',
      notes: 'Invoiced $9.50 per 5kg bag instead of agreed $8.00 contract price.',
      date_created: '2026-11-26',
      is_demo: true,
    },
    {
      discrepancy_id: 'DISC-0005',
      delivery_id: 'DEL-0003',
      delivery_item_id: 'DI-0006',
      type: 'Missing',
      quantity_affected: 1,
      financial_impact: 7.5,
      status: 'Pending',
      notes: 'Only 19 bags of sugar unloaded; 1 bag short on final pallet.',
      date_created: '2026-11-26',
      is_demo: true,
    },
  ];

  const activityLog: ActivityLogEntry[] = [
    {
      id: 'ACT-0006',
      timestamp: '2026-12-10T09:15:00Z',
      date: '2026-12-10',
      message: 'Created purchase order PO-0004 for Coffee Bean Supplier ($360.00)',
      category: 'order',
      severity: 'info',
    },
    {
      id: 'ACT-0005',
      timestamp: '2026-11-26T14:20:00Z',
      date: '2026-11-26',
      message: 'Delivery checked for PO-0003 – 2 discrepancies found ($45.00 est. loss)',
      category: 'delivery',
      severity: 'warning',
    },
    {
      id: 'ACT-0004',
      timestamp: '2026-11-09T11:00:00Z',
      date: '2026-11-09',
      message: 'Discrepancy DISC-0003 (Fresh milk Oat Barista) marked Resolved',
      category: 'discrepancy',
      severity: 'success',
    },
    {
      id: 'ACT-0003',
      timestamp: '2026-11-08T16:45:00Z',
      date: '2026-11-08',
      message: 'Discrepancy DISC-0001 (Fresh milk Whole) marked Refunded ($8.00 recovered)',
      category: 'discrepancy',
      severity: 'success',
    },
    {
      id: 'ACT-0002',
      timestamp: '2026-11-06T10:30:00Z',
      date: '2026-11-06',
      message: 'Delivery checked for PO-0002 – 3 discrepancies found ($27.00 est. loss)',
      category: 'delivery',
      severity: 'warning',
    },
    {
      id: 'ACT-0001',
      timestamp: '2026-10-14T08:50:00Z',
      date: '2026-10-14',
      message: 'Delivery checked for PO-0001 – Verified (no issues)',
      category: 'delivery',
      severity: 'success',
    },
  ];

  return {
    suppliers,
    purchaseOrders,
    purchaseOrderItems,
    deliveries,
    deliveryItems,
    discrepancies,
    activityLog,
  };
}

export function createEmptyStore(): SupplyCheckStore {
  return {
    suppliers: [],
    purchaseOrders: [],
    purchaseOrderItems: [],
    deliveries: [],
    deliveryItems: [],
    discrepancies: [],
    activityLog: [],
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadStore(): SupplyCheckStore {
  if (typeof window === 'undefined') {
    return createDemoSeedData();
  }

  const initialized = window.localStorage.getItem(STORAGE_KEYS.initialized);
  if (!initialized) {
    const demo = createDemoSeedData();
    saveStore(demo);
    window.localStorage.setItem(STORAGE_KEYS.initialized, 'true');
    return demo;
  }

  return {
    suppliers: safeParse<Supplier[]>(window.localStorage.getItem(STORAGE_KEYS.suppliers), []),
    purchaseOrders: safeParse<PurchaseOrder[]>(
      window.localStorage.getItem(STORAGE_KEYS.purchaseOrders),
      []
    ),
    purchaseOrderItems: safeParse<PurchaseOrderItem[]>(
      window.localStorage.getItem(STORAGE_KEYS.purchaseOrderItems),
      []
    ),
    deliveries: safeParse<Delivery[]>(window.localStorage.getItem(STORAGE_KEYS.deliveries), []),
    deliveryItems: safeParse<DeliveryItem[]>(
      window.localStorage.getItem(STORAGE_KEYS.deliveryItems),
      []
    ),
    discrepancies: safeParse<Discrepancy[]>(
      window.localStorage.getItem(STORAGE_KEYS.discrepancies),
      []
    ),
    activityLog: safeParse<ActivityLogEntry[]>(
      window.localStorage.getItem(STORAGE_KEYS.activityLog),
      []
    ),
  };
}

export function saveStore(store: SupplyCheckStore): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEYS.suppliers, JSON.stringify(store.suppliers));
  window.localStorage.setItem(STORAGE_KEYS.purchaseOrders, JSON.stringify(store.purchaseOrders));
  window.localStorage.setItem(
    STORAGE_KEYS.purchaseOrderItems,
    JSON.stringify(store.purchaseOrderItems)
  );
  window.localStorage.setItem(STORAGE_KEYS.deliveries, JSON.stringify(store.deliveries));
  window.localStorage.setItem(STORAGE_KEYS.deliveryItems, JSON.stringify(store.deliveryItems));
  window.localStorage.setItem(STORAGE_KEYS.discrepancies, JSON.stringify(store.discrepancies));
  window.localStorage.setItem(STORAGE_KEYS.activityLog, JSON.stringify(store.activityLog));
  window.localStorage.setItem(STORAGE_KEYS.initialized, 'true');
}

export function generateNextId(prefix: string, existingIds: string[], padLength = 4): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const match = id.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = String(maxNum + 1).padStart(padLength, '0');
  return `${prefix}-${next}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
