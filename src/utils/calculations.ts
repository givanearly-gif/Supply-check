import {
  Delivery,
  DeliveryComparisonSummary,
  DeliveryItem,
  DeliveryLineInput,
  Discrepancy,
  DiscrepancyType,
  LineComparisonResult,
  LineStatusBadge,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
} from '../types/supplycheck';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function calculateExpectedOrderTotal(items: Array<{ expected_qty: number; expected_price: number }>): number {
  return round2(
    items.reduce((sum, item) => sum + Math.max(0, item.expected_qty) * Math.max(0, item.expected_price), 0)
  );
}

export function getPriorReceivedByItem(
  poId: string,
  deliveries: Delivery[],
  deliveryItems: DeliveryItem[]
): Record<string, number> {
  const poDeliveryIds = new Set(
    deliveries.filter((d) => d.po_id === poId).map((d) => d.delivery_id)
  );
  const totals: Record<string, number> = {};
  for (const di of deliveryItems) {
    if (poDeliveryIds.has(di.delivery_id) && di.item_id) {
      totals[di.item_id] = (totals[di.item_id] || 0) + di.received_qty;
    }
  }
  return totals;
}

export function compareDeliveryLines(
  inputs: DeliveryLineInput[],
  isFinal: boolean,
  expectedOrderTotal: number
): DeliveryComparisonSummary {
  const lines: LineComparisonResult[] = inputs.map((input) => {
    const O = Math.max(0, input.expected_qty);
    const EP = Math.max(0, input.expected_price);
    const prior = Math.max(0, input.prior_received_qty);
    const R = Math.max(0, input.received_qty);
    const D = Math.max(0, Math.min(R, input.damaged_qty));
    const AP = Math.max(0, input.actual_price);
    const G = R - D;
    const lineActualTotal = round2(R * AP);

    if (input.is_unordered) {
      const potentialExtraCharge = round2(R * AP);
      const statuses: LineStatusBadge[] = ['Unordered'];
      const drafts: LineComparisonResult['discrepancy_drafts'] =
        R > 0
          ? [
              {
                type: 'Unordered',
                quantity_affected: R,
                financial_impact: 0,
                potential_extra_charge: potentialExtraCharge,
              },
            ]
          : [];

      if (D > 0) {
        statuses.push('Damaged');
      }

      return {
        item_id: '',
        product_name: input.product_name.trim(),
        is_unordered: true,
        ordered_qty: 0,
        prior_received_qty: 0,
        received_qty: R,
        cumulative_received_qty: R,
        damaged_qty: D,
        good_qty: G,
        expected_price: 0,
        actual_price: AP,
        qty_difference: -R,
        missing_qty: 0,
        outstanding_qty: 0,
        over_delivery_qty: R,
        missing_value: 0,
        damaged_value: round2(D * AP),
        price_diff_per_unit: 0,
        overcharge_value: 0,
        savings_value: 0,
        potential_extra_charge: potentialExtraCharge,
        line_loss: 0,
        line_actual_total: lineActualTotal,
        statuses,
        discrepancy_drafts: drafts,
      };
    }

    const cumulativeReceived = prior + R;
    const qtyDifference = O - cumulativeReceived;

    // Missing vs Outstanding (partial deliveries)
    const shortfall = Math.max(0, O - cumulativeReceived);
    const missingQty = isFinal ? shortfall : 0;
    const outstandingQty = !isFinal ? shortfall : 0;
    const missingValue = round2(missingQty * EP);

    // Over-delivery (cumulative exceeds O; count new excess in this delivery)
    const overDeliveryQty = Math.max(0, cumulativeReceived - Math.max(O, prior));
    const potentialExtraCharge = round2(overDeliveryQty * AP);

    // Damaged (valued at actual price)
    const damagedValue = round2(D * AP);

    // Price difference (overcharge applies only to good units G to avoid double-counting damaged)
    const priceDiffPerUnit = round2(AP - EP);
    const overchargeValue = AP > EP ? round2(G * (AP - EP)) : 0;
    const savingsValue = AP < EP ? round2(G * (EP - AP)) : 0;

    const lineLoss = round2(missingValue + damagedValue + overchargeValue);

    const statuses: LineStatusBadge[] = [];
    const drafts: LineComparisonResult['discrepancy_drafts'] = [];

    if (missingQty > 0) {
      statuses.push('Missing');
      drafts.push({
        type: 'Missing',
        quantity_affected: missingQty,
        financial_impact: missingValue,
      });
    }

    if (D > 0) {
      statuses.push('Damaged');
      drafts.push({
        type: 'Damaged',
        quantity_affected: D,
        financial_impact: damagedValue,
      });
    }

    if (AP > EP && (G > 0 || D === 0)) {
      // If G > 0, overcharge is G * (AP - EP). If R === D and R > 0, damaged already captures full AP.
      if (overchargeValue > 0) {
        statuses.push('Price Difference');
        drafts.push({
          type: 'Price',
          quantity_affected: G,
          financial_impact: overchargeValue,
        });
      }
    }

    if (overDeliveryQty > 0) {
      statuses.push('Over-delivered');
      drafts.push({
        type: 'Over-delivery',
        quantity_affected: overDeliveryQty,
        financial_impact: 0,
        potential_extra_charge: potentialExtraCharge,
      });
    }

    if (drafts.length === 0) {
      if (outstandingQty > 0) {
        statuses.push('Outstanding');
      } else {
        statuses.push('OK');
      }
    }

    return {
      item_id: input.item_id,
      product_name: input.product_name,
      is_unordered: false,
      ordered_qty: O,
      prior_received_qty: prior,
      received_qty: R,
      cumulative_received_qty: cumulativeReceived,
      damaged_qty: D,
      good_qty: G,
      expected_price: EP,
      actual_price: AP,
      qty_difference: qtyDifference,
      missing_qty: missingQty,
      outstanding_qty: outstandingQty,
      over_delivery_qty: overDeliveryQty,
      missing_value: missingValue,
      damaged_value: damagedValue,
      price_diff_per_unit: priceDiffPerUnit,
      overcharge_value: overchargeValue,
      savings_value: savingsValue,
      potential_extra_charge: potentialExtraCharge,
      line_loss: lineLoss,
      line_actual_total: lineActualTotal,
      statuses,
      discrepancy_drafts: drafts,
    };
  });

  const actualDeliveryTotal = round2(lines.reduce((s, l) => s + l.line_actual_total, 0));
  const totalPotentialLoss = round2(lines.reduce((s, l) => s + l.line_loss, 0));
  const totalPotentialExtraCharge = round2(lines.reduce((s, l) => s + l.potential_extra_charge, 0));
  const totalSavings = round2(lines.reduce((s, l) => s + l.savings_value, 0));
  const discrepancyCount = lines.reduce((s, l) => s + l.discrepancy_drafts.length, 0);

  return {
    lines,
    expected_order_total: round2(expectedOrderTotal),
    actual_delivery_total: actualDeliveryTotal,
    total_potential_loss: totalPotentialLoss,
    total_potential_extra_charge: totalPotentialExtraCharge,
    total_savings: totalSavings,
    discrepancy_count: discrepancyCount,
    result: discrepancyCount === 0 ? 'Verified' : 'Discrepancy Found',
  };
}

export function isDuplicateDelivery(
  poId: string,
  deliveryDate: string,
  inputs: DeliveryLineInput[],
  deliveries: Delivery[],
  deliveryItems: DeliveryItem[]
): boolean {
  const samePoAndDate = deliveries.filter(
    (d) => d.po_id === poId && d.delivery_date === deliveryDate
  );
  if (samePoAndDate.length === 0) return false;

  const signature = inputs
    .filter((i) => i.received_qty > 0 || !i.is_unordered)
    .map((i) => `${i.item_id || i.product_name.trim().toLowerCase()}:${i.received_qty}:${i.damaged_qty}`)
    .sort()
    .join('|');

  for (const existing of samePoAndDate) {
    const existingItems = deliveryItems.filter((di) => di.delivery_id === existing.delivery_id);
    const existingSig = existingItems
      .map((di) => `${di.item_id || di.product_name.trim().toLowerCase()}:${di.received_qty}:${di.damaged_qty}`)
      .sort()
      .join('|');
    if (existingSig === signature) {
      return true;
    }
  }
  return false;
}

export interface DashboardMetrics {
  totalPurchaseOrders: number;
  deliveriesChecked: number;
  discrepanciesDetected: number;
  unresolvedIssues: number;
  resolvedIssues: number;
  refundedIssues: number;
  estimatedFinancialLosses: number;
  confirmedRefunds: number;
  verifiedDeliveries: number;
  discrepancyDeliveries: number;
}

export function computeDashboardMetrics(
  purchaseOrders: PurchaseOrder[],
  deliveries: Delivery[],
  discrepancies: Discrepancy[]
): DashboardMetrics {
  const totalPurchaseOrders = purchaseOrders.length;
  const deliveriesChecked = deliveries.length;
  const discrepanciesDetected = discrepancies.length;
  const unresolvedIssues = discrepancies.filter(
    (d) => d.status === 'Pending' || d.status === 'Contacted Supplier'
  ).length;
  const resolvedIssues = discrepancies.filter((d) => d.status === 'Resolved').length;
  const refundedIssues = discrepancies.filter((d) => d.status === 'Refunded').length;

  // Blueprint page 12: Estimated Losses = sum of financial_impact excluding status Refunded
  const estimatedFinancialLosses = round2(
    discrepancies
      .filter((d) => d.status !== 'Refunded')
      .reduce((sum, d) => sum + d.financial_impact, 0)
  );

  const confirmedRefunds = round2(
    discrepancies
      .filter((d) => d.status === 'Refunded')
      .reduce((sum, d) => sum + d.financial_impact, 0)
  );

  const verifiedDeliveries = deliveries.filter((d) => d.result === 'Verified').length;
  const discrepancyDeliveries = deliveries.filter((d) => d.result === 'Discrepancy Found').length;

  return {
    totalPurchaseOrders,
    deliveriesChecked,
    discrepanciesDetected,
    unresolvedIssues,
    resolvedIssues,
    refundedIssues,
    estimatedFinancialLosses,
    confirmedRefunds,
    verifiedDeliveries,
    discrepancyDeliveries,
  };
}

export interface SupplierHistoryRow {
  supplier: Supplier;
  ordersCount: number;
  deliveriesCount: number;
  discrepanciesCount: number;
  totalLoss: number;
  confirmedRefunds: number;
  discrepancyRate: number; // % of deliveries with discrepancies (or 0 if no deliveries)
}

export function computeSupplierHistory(
  suppliers: Supplier[],
  purchaseOrders: PurchaseOrder[],
  deliveries: Delivery[],
  discrepancies: Discrepancy[]
): SupplierHistoryRow[] {
  const poById = new Map(purchaseOrders.map((po) => [po.po_id, po]));
  const delById = new Map(deliveries.map((del) => [del.delivery_id, del]));

  return suppliers.map((supplier) => {
    const supplierOrders = purchaseOrders.filter((po) => po.supplier_id === supplier.supplier_id);
    const poIds = new Set(supplierOrders.map((po) => po.po_id));
    const supplierDeliveries = deliveries.filter((del) => poIds.has(del.po_id));
    const delIds = new Set(supplierDeliveries.map((del) => del.delivery_id));
    const supplierDiscrepancies = discrepancies.filter((disc) => delIds.has(disc.delivery_id));

    const totalLoss = round2(
      supplierDiscrepancies
        .filter((d) => d.status !== 'Refunded')
        .reduce((sum, d) => sum + d.financial_impact, 0)
    );
    const confirmedRefunds = round2(
      supplierDiscrepancies
        .filter((d) => d.status === 'Refunded')
        .reduce((sum, d) => sum + d.financial_impact, 0)
    );

    const deliveriesWithIssues = supplierDeliveries.filter((d) => {
      const po = poById.get(d.po_id);
      return po && d.result === 'Discrepancy Found';
    }).length;

    // Ensure delById reference is consistent
    void delById;

    const discrepancyRate =
      supplierDeliveries.length > 0
        ? round2((deliveriesWithIssues / supplierDeliveries.length) * 100)
        : 0;

    return {
      supplier,
      ordersCount: supplierOrders.length,
      deliveriesCount: supplierDeliveries.length,
      discrepanciesCount: supplierDiscrepancies.length,
      totalLoss,
      confirmedRefunds,
      discrepancyRate,
    };
  });
}

export function getDiscrepancyContext(
  discrepancy: Discrepancy,
  deliveries: Delivery[],
  deliveryItems: DeliveryItem[],
  purchaseOrders: PurchaseOrder[],
  purchaseOrderItems: PurchaseOrderItem[],
  suppliers: Supplier[]
) {
  const delivery = deliveries.find((d) => d.delivery_id === discrepancy.delivery_id);
  const deliveryItem = deliveryItems.find(
    (di) => di.delivery_item_id === discrepancy.delivery_item_id
  );
  const po = delivery ? purchaseOrders.find((p) => p.po_id === delivery.po_id) : undefined;
  const poItem =
    deliveryItem && deliveryItem.item_id
      ? purchaseOrderItems.find((pi) => pi.item_id === deliveryItem.item_id)
      : undefined;
  const supplier = po ? suppliers.find((s) => s.supplier_id === po.supplier_id) : undefined;

  return {
    delivery,
    deliveryItem,
    po,
    poItem,
    supplier,
  };
}

export function getDiscrepancyTypeBreakdown(discrepancies: Discrepancy[]): Record<DiscrepancyType, number> {
  const counts: Record<DiscrepancyType, number> = {
    Missing: 0,
    Damaged: 0,
    Price: 0,
    'Over-delivery': 0,
    Unordered: 0,
  };
  for (const d of discrepancies) {
    counts[d.type] = (counts[d.type] || 0) + 1;
  }
  return counts;
}

export function getMonthlyOrderValues(purchaseOrders: PurchaseOrder[]): Array<{ month: string; total: number }> {
  const map = new Map<string, number>();
  for (const po of purchaseOrders) {
    const monthKey = po.order_date.slice(0, 7); // YYYY-MM
    map.set(monthKey, round2((map.get(monthKey) || 0) + po.expected_total));
  }
  const sortedKeys = Array.from(map.keys()).sort();
  return sortedKeys.map((key) => {
    const [year, month] = key.split('-');
    const date = new Date(Number(year), Number(month) - 1, 1);
    const label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return { month: label, total: map.get(key) || 0 };
  });
}
