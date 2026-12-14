export type PageId =
  | 'dashboard'
  | 'suppliers'
  | 'purchase-orders'
  | 'delivery-verification'
  | 'discrepancies'
  | 'reports';

export interface Supplier {
  supplier_id: string; // e.g., SUP-001
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address?: string;
  is_demo?: boolean;
}

export type PurchaseOrderStatus = 'Open' | 'Partially Received' | 'Completed';

export interface PurchaseOrder {
  po_id: string; // e.g., PO-0001
  supplier_id: string;
  order_date: string; // YYYY-MM-DD
  expected_total: number;
  status: PurchaseOrderStatus;
  is_demo?: boolean;
}

export interface PurchaseOrderItem {
  item_id: string;
  po_id: string;
  product_name: string;
  expected_qty: number;
  expected_price: number;
}

export type DeliveryResult = 'Verified' | 'Discrepancy Found';

export interface Delivery {
  delivery_id: string; // e.g., DEL-0001
  po_id: string;
  delivery_date: string; // YYYY-MM-DD
  is_final: boolean;
  actual_total: number;
  result: DeliveryResult;
  is_demo?: boolean;
}

export interface DeliveryItem {
  delivery_item_id: string;
  delivery_id: string;
  item_id: string; // empty string if unordered
  product_name: string;
  received_qty: number;
  damaged_qty: number;
  actual_price: number;
}

export type DiscrepancyType =
  | 'Missing'
  | 'Damaged'
  | 'Price'
  | 'Over-delivery'
  | 'Unordered';

export type DiscrepancyStatus =
  | 'Pending'
  | 'Contacted Supplier'
  | 'Resolved'
  | 'Refunded';

export interface Discrepancy {
  discrepancy_id: string;
  delivery_id: string;
  delivery_item_id: string;
  type: DiscrepancyType;
  quantity_affected: number;
  financial_impact: number;
  potential_extra_charge?: number; // informational for Over-delivery & Unordered
  status: DiscrepancyStatus;
  notes: string;
  date_created: string; // YYYY-MM-DD
  status_updated_at?: string; // ISO or YYYY-MM-DD
  is_demo?: boolean;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string; // ISO timestamp for sorting newest first
  date: string; // YYYY-MM-DD
  message: string;
  category: 'order' | 'delivery' | 'discrepancy' | 'supplier';
  severity: 'info' | 'success' | 'warning';
}

export interface DeliveryLineInput {
  item_id: string; // empty if unordered
  product_name: string;
  expected_qty: number; // 0 if unordered
  expected_price: number; // 0 if unordered
  prior_received_qty: number; // 0 if unordered
  received_qty: number;
  damaged_qty: number;
  actual_price: number;
  is_unordered: boolean;
}

export type LineStatusBadge =
  | 'OK'
  | 'Outstanding'
  | 'Missing'
  | 'Damaged'
  | 'Price Difference'
  | 'Over-delivered'
  | 'Unordered';

export interface LineComparisonResult {
  item_id: string;
  product_name: string;
  is_unordered: boolean;
  ordered_qty: number;
  prior_received_qty: number;
  received_qty: number;
  cumulative_received_qty: number;
  damaged_qty: number;
  good_qty: number;
  expected_price: number;
  actual_price: number;
  qty_difference: number; // O - cumulative_received
  missing_qty: number;
  outstanding_qty: number;
  over_delivery_qty: number;
  missing_value: number;
  damaged_value: number;
  price_diff_per_unit: number;
  overcharge_value: number;
  savings_value: number;
  potential_extra_charge: number;
  line_loss: number;
  line_actual_total: number;
  statuses: LineStatusBadge[];
  discrepancy_drafts: Array<{
    type: DiscrepancyType;
    quantity_affected: number;
    financial_impact: number;
    potential_extra_charge?: number;
  }>;
}

export interface DeliveryComparisonSummary {
  lines: LineComparisonResult[];
  expected_order_total: number;
  actual_delivery_total: number;
  total_potential_loss: number;
  total_potential_extra_charge: number;
  total_savings: number;
  discrepancy_count: number;
  result: DeliveryResult;
}

export interface SupplyCheckStore {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  deliveries: Delivery[];
  deliveryItems: DeliveryItem[];
  discrepancies: Discrepancy[];
  activityLog: ActivityLogEntry[];
}
