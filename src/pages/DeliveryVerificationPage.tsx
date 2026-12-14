import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  Delivery,
  DeliveryComparisonSummary,
  DeliveryItem,
  DeliveryLineInput,
  PageId,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
} from '../types/supplycheck';
import {
  compareDeliveryLines,
  formatCurrency,
  getPriorReceivedByItem,
  isDuplicateDelivery,
  round2,
} from '../utils/calculations';
import { getTodayISO } from '../utils/storage';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';

interface DeliveryVerificationPageProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  deliveries: Delivery[];
  deliveryItems: DeliveryItem[];
  initialPoId?: string | null;
  onClearInitialPoId: () => void;
  onSaveDelivery: (payload: {
    po: PurchaseOrder;
    deliveryDate: string;
    isFinal: boolean;
    inputs: DeliveryLineInput[];
    comparison: DeliveryComparisonSummary;
  }) => { deliveryId: string };
  onNavigate: (page: PageId) => void;
}

interface LineDraft {
  item_id: string;
  product_name: string;
  expected_qty: number;
  expected_price: number;
  prior_received_qty: number;
  received_qty: string;
  damaged_qty: string;
  actual_price: string;
}

interface UnorderedDraft {
  key: string;
  product_name: string;
  received_qty: string;
  damaged_qty: string;
  actual_price: string;
}

interface LineValidationError {
  received?: string;
  damaged?: string;
  price?: string;
  name?: string;
}

export const DeliveryVerificationPage: React.FC<DeliveryVerificationPageProps> = ({
  suppliers,
  purchaseOrders,
  purchaseOrderItems,
  deliveries,
  deliveryItems,
  initialPoId,
  onClearInitialPoId,
  onSaveDelivery,
  onNavigate,
}) => {
  const openOrders = useMemo(
    () =>
      purchaseOrders
        .filter((po) => po.status !== 'Completed')
        .sort((a, b) => b.order_date.localeCompare(a.order_date)),
    [purchaseOrders]
  );

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.supplier_id, s])),
    [suppliers]
  );

  const [selectedPoId, setSelectedPoId] = useState<string>('');
  const [deliveryDate, setDeliveryDate] = useState<string>(getTodayISO());
  const [isFinal, setIsFinal] = useState<boolean>(true);
  const [lineDrafts, setLineDrafts] = useState<LineDraft[]>([]);
  const [unorderedDrafts, setUnorderedDrafts] = useState<UnorderedDraft[]>([]);
  const [lineErrors, setLineErrors] = useState<Record<string, LineValidationError>>({});
  const [dateError, setDateError] = useState<string>('');
  const [duplicateConfirmOpen, setDuplicateConfirmOpen] = useState<boolean>(false);
  const [pendingSubmitPayload, setPendingSubmitPayload] = useState<{
    po: PurchaseOrder;
    deliveryDate: string;
    isFinal: boolean;
    inputs: DeliveryLineInput[];
    comparison: DeliveryComparisonSummary;
  } | null>(null);

  const [savedResult, setSavedResult] = useState<{
    deliveryId: string;
    poId: string;
    supplierName: string;
    deliveryDate: string;
    isFinal: boolean;
    comparison: DeliveryComparisonSummary;
  } | null>(null);

  // Pick initialPoId or default first open PO
  useEffect(() => {
    if (initialPoId) {
      const target = openOrders.find((p) => p.po_id === initialPoId);
      if (target) {
        setSelectedPoId(target.po_id);
        setSavedResult(null);
      }
      onClearInitialPoId();
    } else if (!selectedPoId && openOrders.length > 0 && !savedResult) {
      setSelectedPoId(openOrders[0].po_id);
    }
  }, [initialPoId, openOrders, selectedPoId, savedResult, onClearInitialPoId]);

  const selectedPo = useMemo(
    () => openOrders.find((po) => po.po_id === selectedPoId) || null,
    [openOrders, selectedPoId]
  );

  // Hydrate line drafts when PO changes
  useEffect(() => {
    if (!selectedPo) {
      setLineDrafts([]);
      setUnorderedDrafts([]);
      setLineErrors({});
      return;
    }

    const items = purchaseOrderItems.filter((item) => item.po_id === selectedPo.po_id);
    const priorMap = getPriorReceivedByItem(selectedPo.po_id, deliveries, deliveryItems);

    setLineDrafts(
      items.map((item) => ({
        item_id: item.item_id,
        product_name: item.product_name,
        expected_qty: item.expected_qty,
        expected_price: item.expected_price,
        prior_received_qty: priorMap[item.item_id] || 0,
        received_qty: '',
        damaged_qty: '0',
        actual_price: item.expected_price.toFixed(2),
      }))
    );
    setUnorderedDrafts([]);
    setLineErrors({});
    setDateError('');
    setDeliveryDate(getTodayISO());
    setIsFinal(true);
  }, [selectedPo, purchaseOrderItems, deliveries, deliveryItems]);

  const fillRemainingExpected = () => {
    setLineDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        received_qty: String(Math.max(0, d.expected_qty - d.prior_received_qty)),
        damaged_qty: '0',
        actual_price: d.expected_price.toFixed(2),
      }))
    );
    setLineErrors({});
  };

  const addUnorderedRow = () => {
    setUnorderedDrafts((prev) => [
      ...prev,
      {
        key: `unord-${Date.now()}-${prev.length}`,
        product_name: '',
        received_qty: '1',
        damaged_qty: '0',
        actual_price: '0.00',
      },
    ]);
  };

  const removeUnorderedRow = (key: string) => {
    setUnorderedDrafts((prev) => prev.filter((u) => u.key !== key));
    setLineErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const liveComparison = useMemo(() => {
    if (!selectedPo) return null;
    const inputs: DeliveryLineInput[] = [
      ...lineDrafts.map((d) => ({
        item_id: d.item_id,
        product_name: d.product_name,
        expected_qty: d.expected_qty,
        expected_price: d.expected_price,
        prior_received_qty: d.prior_received_qty,
        received_qty: Math.max(0, Number(d.received_qty) || 0),
        damaged_qty: Math.max(0, Number(d.damaged_qty) || 0),
        actual_price: Math.max(0, Number(d.actual_price) || 0),
        is_unordered: false,
      })),
      ...unorderedDrafts
        .filter((u) => u.product_name.trim() !== '' || (Number(u.received_qty) || 0) > 0)
        .map((u) => ({
          item_id: '',
          product_name: u.product_name.trim() || 'Unordered Item',
          expected_qty: 0,
          expected_price: 0,
          prior_received_qty: 0,
          received_qty: Math.max(0, Number(u.received_qty) || 0),
          damaged_qty: Math.max(0, Number(u.damaged_qty) || 0),
          actual_price: Math.max(0, Number(u.actual_price) || 0),
          is_unordered: true,
        })),
    ];

    return compareDeliveryLines(inputs, isFinal, selectedPo.expected_total);
  }, [selectedPo, lineDrafts, unorderedDrafts, isFinal]);

  const validateAndSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPo) return;

    const nextErrors: Record<string, LineValidationError> = {};
    let hasError = false;

    if (!deliveryDate) {
      setDateError('Delivery date is required.');
      hasError = true;
    } else {
      setDateError('');
    }

    const parsedOrdered: DeliveryLineInput[] = [];
    for (const d of lineDrafts) {
      const err: LineValidationError = {};
      const r = Number(d.received_qty);
      const dmg = Number(d.damaged_qty === '' ? '0' : d.damaged_qty);
      const ap = Number(d.actual_price);

      if (d.received_qty.trim() === '' || !Number.isFinite(r) || r < 0) {
        err.received = 'Enter received qty (≥ 0)';
        hasError = true;
      }
      if (!Number.isFinite(dmg) || dmg < 0) {
        err.damaged = 'Damaged qty ≥ 0';
        hasError = true;
      } else if (Number.isFinite(r) && r >= 0 && dmg > r) {
        err.damaged = 'Damaged cannot exceed received';
        hasError = true;
      }
      if (d.actual_price.trim() === '' || !Number.isFinite(ap) || ap < 0) {
        err.price = 'Price must be ≥ 0';
        hasError = true;
      }

      if (Object.keys(err).length > 0) {
        nextErrors[d.item_id] = err;
      } else {
        parsedOrdered.push({
          item_id: d.item_id,
          product_name: d.product_name,
          expected_qty: d.expected_qty,
          expected_price: d.expected_price,
          prior_received_qty: d.prior_received_qty,
          received_qty: round2(r),
          damaged_qty: round2(dmg),
          actual_price: round2(ap),
          is_unordered: false,
        });
      }
    }

    const parsedUnordered: DeliveryLineInput[] = [];
    for (const u of unorderedDrafts) {
      const err: LineValidationError = {};
      const r = Number(u.received_qty);
      const dmg = Number(u.damaged_qty === '' ? '0' : u.damaged_qty);
      const ap = Number(u.actual_price);

      if (!u.product_name.trim()) {
        err.name = 'Product name required';
        hasError = true;
      }
      if (u.received_qty.trim() === '' || !Number.isFinite(r) || r <= 0) {
        err.received = 'Qty must be > 0';
        hasError = true;
      }
      if (!Number.isFinite(dmg) || dmg < 0) {
        err.damaged = 'Damaged ≥ 0';
        hasError = true;
      } else if (Number.isFinite(r) && r >= 0 && dmg > r) {
        err.damaged = 'Damaged > received';
        hasError = true;
      }
      if (u.actual_price.trim() === '' || !Number.isFinite(ap) || ap < 0) {
        err.price = 'Price ≥ 0';
        hasError = true;
      }

      if (Object.keys(err).length > 0) {
        nextErrors[u.key] = err;
      } else {
        parsedUnordered.push({
          item_id: '',
          product_name: u.product_name.trim(),
          expected_qty: 0,
          expected_price: 0,
          prior_received_qty: 0,
          received_qty: round2(r),
          damaged_qty: round2(dmg),
          actual_price: round2(ap),
          is_unordered: true,
        });
      }
    }

    if (hasError) {
      setLineErrors(nextErrors);
      return;
    }

    const allInputs = [...parsedOrdered, ...parsedUnordered];
    const comparison = compareDeliveryLines(allInputs, isFinal, selectedPo.expected_total);
    const payload = {
      po: selectedPo,
      deliveryDate,
      isFinal,
      inputs: allInputs,
      comparison,
    };

    if (isDuplicateDelivery(selectedPo.po_id, deliveryDate, allInputs, deliveries, deliveryItems)) {
      setPendingSubmitPayload(payload);
      setDuplicateConfirmOpen(true);
      return;
    }

    finalizeSave(payload);
  };

  const finalizeSave = (payload: {
    po: PurchaseOrder;
    deliveryDate: string;
    isFinal: boolean;
    inputs: DeliveryLineInput[];
    comparison: DeliveryComparisonSummary;
  }) => {
    const { deliveryId } = onSaveDelivery(payload);
    const supplierName =
      supplierMap.get(payload.po.supplier_id)?.name || 'Unknown Supplier';
    setSavedResult({
      deliveryId,
      poId: payload.po.po_id,
      supplierName,
      deliveryDate: payload.deliveryDate,
      isFinal: payload.isFinal,
      comparison: payload.comparison,
    });
    setPendingSubmitPayload(null);
    setDuplicateConfirmOpen(false);
  };

  const recentDeliveries = useMemo(() => {
    const poMap = new Map(purchaseOrders.map((p) => [p.po_id, p]));
    return [...deliveries]
      .sort((a, b) => b.delivery_date.localeCompare(a.delivery_date) || b.delivery_id.localeCompare(a.delivery_id))
      .slice(0, 8)
      .map((d) => {
        const po = poMap.get(d.po_id);
        const sup = po ? supplierMap.get(po.supplier_id) : undefined;
        return { delivery: d, po, supplier: sup };
      });
  }, [deliveries, purchaseOrders, supplierMap]);

  // RESULT SCREEN
  if (savedResult) {
    const { comparison } = savedResult;
    const isVerified = comparison.result === 'Verified';
    return (
      <div className="space-y-6">
        {/* Result Summary Banner */}
        <div
          className="sc-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          style={{
            backgroundColor: isVerified ? '#16A36A' : '#E94B55',
            color: '#FFFFFF',
            borderColor: 'transparent',
          }}
        >
          <div className="flex items-start gap-3">
            {isVerified ? (
              <CheckCircle2 className="w-7 h-7 shrink-0 mt-0.5 text-white" />
            ) : (
              <AlertTriangle className="w-7 h-7 shrink-0 mt-0.5 text-white" />
            )}
            <div>
              <div className="text-xs font-mono-num text-white/85">
                {savedResult.deliveryId} · {savedResult.poId} · {savedResult.supplierName} ·{' '}
                {savedResult.deliveryDate}
              </div>
              <h2 className="text-xl font-bold text-white mt-0.5">
                {isVerified
                  ? 'Verified – no issues'
                  : `${comparison.discrepancy_count} ${
                      comparison.discrepancy_count === 1 ? 'discrepancy' : 'discrepancies'
                    } found – estimated loss ${formatCurrency(comparison.total_potential_loss)}`}
              </h2>
              <p className="text-sm text-white/90 mt-1">
                {savedResult.isFinal
                  ? 'Order marked Completed.'
                  : 'Recorded as Partial Delivery (order status: Partially Received).'}
                {comparison.total_potential_extra_charge > 0 &&
                  ` Potential extra charge for over-delivered/unordered units: ${formatCurrency(
                    comparison.total_potential_extra_charge
                  )} (not counted as loss).`}
                {comparison.total_savings > 0 &&
                  ` Price savings detected: ${formatCurrency(comparison.total_savings)}.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSavedResult(null);
                setSelectedPoId('');
              }}
              className="sc-btn"
              style={{
                backgroundColor: '#FFFFFF',
                color: isVerified ? '#16A36A' : '#E94B55',
                border: '1px solid #FFFFFF',
              }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Verify Another Delivery</span>
            </button>
            {!isVerified && (
              <button
                type="button"
                onClick={() => onNavigate('discrepancies')}
                className="sc-btn"
                style={{
                  backgroundColor: '#142C4E',
                  color: '#FFFFFF',
                  border: '1px solid #142C4E',
                }}
              >
                <span>Track Discrepancies</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Comparison Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sc-card p-5">
            <div className="text-xs font-medium text-[#142C4E]/70">Expected Order Total</div>
            <div className="text-2xl font-bold font-mono-num text-[#142C4E] mt-1">
              {formatCurrency(comparison.expected_order_total)}
            </div>
          </div>
          <div className="sc-card p-5">
            <div className="text-xs font-medium text-[#142C4E]/70">
              Actual Delivery Total (This Shipment)
            </div>
            <div className="text-2xl font-bold font-mono-num text-[#142C4E] mt-1">
              {formatCurrency(comparison.actual_delivery_total)}
            </div>
          </div>
          <div className="sc-card p-5">
            <div className="text-xs font-medium text-[#142C4E]/70">Estimated Financial Loss</div>
            <div
              className="text-2xl font-bold font-mono-num mt-1"
              style={{
                color: comparison.total_potential_loss > 0 ? '#E94B55' : '#16A36A',
              }}
            >
              {formatCurrency(comparison.total_potential_loss)}
            </div>
          </div>
        </div>

        {/* Line-by-line Comparison Breakdown */}
        <div className="sc-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#142C4E]/10">
            <h3 className="text-base font-bold text-[#142C4E]">Line-by-Line Comparison</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr
                  className="text-xs font-semibold text-[#142C4E]/70 border-b"
                  style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                >
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Ordered</th>
                  <th className="py-3 px-4 text-right">Received</th>
                  <th className="py-3 px-4 text-right">Damaged</th>
                  <th className="py-3 px-4 text-right">Good</th>
                  <th className="py-3 px-4 text-right">Expected Price</th>
                  <th className="py-3 px-4 text-right">Actual Price</th>
                  <th className="py-3 px-4">Result</th>
                  <th className="py-3 px-4 text-right">Financial Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142C4E]/10">
                {comparison.lines.map((line, idx) => (
                  <tr key={`${line.item_id || 'unord'}-${idx}`}>
                    <td className="py-3.5 px-4 font-medium text-[#142C4E]">
                      {line.product_name}
                      {line.prior_received_qty > 0 && (
                        <div className="text-xs text-[#142C4E]/60 font-mono-num">
                          Prior received: {line.prior_received_qty} · Cumulative:{' '}
                          {line.cumulative_received_qty}
                        </div>
                      )}
                      {line.outstanding_qty > 0 && (
                        <div className="text-xs font-medium text-[#2675D8] mt-0.5">
                          {line.outstanding_qty} units outstanding (partial delivery)
                        </div>
                      )}
                      {line.savings_value > 0 && (
                        <div className="text-xs font-medium text-[#16A36A] mt-0.5">
                          Price savings: {formatCurrency(line.savings_value)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {line.is_unordered ? '—' : line.ordered_qty}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">{line.received_qty}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num">{line.damaged_qty}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num">{line.good_qty}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {line.is_unordered ? '—' : formatCurrency(line.expected_price)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {formatCurrency(line.actual_price)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {line.statuses.map((st) => (
                          <StatusBadge key={st} status={st} />
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {line.line_loss > 0 ? (
                        <span className="font-bold text-[#E94B55]">
                          {formatCurrency(line.line_loss)}
                        </span>
                      ) : line.potential_extra_charge > 0 ? (
                        <span className="text-xs text-[#142C4E]/80">
                          Extra: {formatCurrency(line.potential_extra_charge)}
                        </span>
                      ) : (
                        <span className="text-[#16A36A] font-semibold">$0.00</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Select Purchase Order */}
      <div className="sc-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#142C4E]/10">
          <div>
            <h2 className="text-base font-bold text-[#142C4E]">
              Step 1: Select Purchase Order to Verify
            </h2>
            <p className="text-xs text-[#142C4E]/65 mt-0.5">
              Only Open or Partially Received orders can accept deliveries. Completed orders are locked.
            </p>
          </div>
          {openOrders.length > 0 && selectedPo && (
            <button
              type="button"
              onClick={fillRemainingExpected}
              className="sc-btn sc-btn-secondary"
            >
              Fill Expected Quantities
            </button>
          )}
        </div>

        {openOrders.length === 0 ? (
          <div className="py-10 text-center">
            <ClipboardCheck className="w-10 h-10 mx-auto text-[#142C4E]/35" />
            <h3 className="mt-3 text-base font-bold text-[#142C4E]">
              No open purchase orders available
            </h3>
            <p className="mt-1 text-sm text-[#142C4E]/65 max-w-md mx-auto">
              All existing purchase orders are marked Completed. Create a new purchase order to check an incoming delivery.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('purchase-orders')}
              className="sc-btn sc-btn-primary mt-4"
            >
              <FileText className="w-4 h-4" />
              <span>Go to Purchase Orders</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                Purchase Order
              </label>
              <select
                value={selectedPoId}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="sc-input"
              >
                {openOrders.map((po) => {
                  const sup = supplierMap.get(po.supplier_id);
                  return (
                    <option key={po.po_id} value={po.po_id}>
                      {po.po_id} — {sup?.name || 'Unknown Supplier'} ({po.order_date}) ·{' '}
                      {formatCurrency(po.expected_total)} [{po.status}]
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedPo && (
              <div
                className="p-3 rounded-lg flex items-center justify-between gap-3"
                style={{ backgroundColor: '#EAF1F9' }}
              >
                <div>
                  <div className="text-xs text-[#142C4E]/65">Order Status</div>
                  <div className="mt-0.5">
                    <StatusBadge status={selectedPo.status} />
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#142C4E]/65">Expected Total</div>
                  <div className="text-base font-bold font-mono-num text-[#142C4E]">
                    {formatCurrency(selectedPo.expected_total)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 2: Enter Actual Delivery Information */}
      {selectedPo && (
        <form onSubmit={validateAndSubmit} noValidate className="sc-card p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-[#142C4E]/10">
            <div>
              <h2 className="text-base font-bold text-[#142C4E]">
                Step 2: Enter Actual Delivery Information ({selectedPo.po_id})
              </h2>
              <p className="text-xs text-[#142C4E]/65 mt-0.5">
                Enter total units physically received (including any damaged units), actual unit price billed, and damaged count.
              </p>
            </div>
            <div className="w-full md:w-52">
              <label className="block text-xs font-semibold text-[#142C4E] mb-1">
                Delivery Date <span className="text-[#E94B55]">*</span>
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => {
                  setDeliveryDate(e.target.value);
                  if (dateError) setDateError('');
                }}
                className={`sc-input ${dateError ? 'sc-input-error' : ''}`}
              />
              {dateError && <p className="mt-1 text-xs text-[#E94B55]">{dateError}</p>}
            </div>
          </div>

          {/* Ordered Products Table */}
          <div className="overflow-x-auto border rounded-lg border-[#142C4E]/15">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr
                  className="text-xs font-semibold text-[#142C4E]/75 border-b"
                  style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                >
                  <th className="py-3 px-3">Ordered Product</th>
                  <th className="py-3 px-3 text-right">Ordered Qty</th>
                  <th className="py-3 px-3 text-right">Expected Price</th>
                  <th className="py-3 px-3 w-36">Received Qty *</th>
                  <th className="py-3 px-3 w-36">Actual Unit Price ($) *</th>
                  <th className="py-3 px-3 w-32">Damaged Qty</th>
                  <th className="py-3 px-3 text-right">Line Status Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142C4E]/10">
                {lineDrafts.map((draft, idx) => {
                  const err = lineErrors[draft.item_id];
                  const previewLine = liveComparison?.lines[idx];
                  const hasInput = draft.received_qty.trim() !== '';

                  return (
                    <tr key={draft.item_id}>
                      <td className="p-3 align-top">
                        <div className="font-semibold text-[#142C4E]">{draft.product_name}</div>
                        {draft.prior_received_qty > 0 && (
                          <div className="text-xs text-[#2675D8] font-mono-num mt-0.5">
                            Previously received: {draft.prior_received_qty} · Remaining:{' '}
                            {Math.max(0, draft.expected_qty - draft.prior_received_qty)}
                          </div>
                        )}
                      </td>
                      <td className="p-3 align-top text-right font-mono-num font-semibold text-[#142C4E]">
                        {draft.expected_qty}
                      </td>
                      <td className="p-3 align-top text-right font-mono-num text-[#142C4E]">
                        {formatCurrency(draft.expected_price)}
                      </td>
                      <td className="p-3 align-top">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={draft.received_qty}
                          placeholder={`e.g. ${Math.max(0, draft.expected_qty - draft.prior_received_qty)}`}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLineDrafts((prev) =>
                              prev.map((d) =>
                                d.item_id === draft.item_id ? { ...d, received_qty: val } : d
                              )
                            );
                            if (lineErrors[draft.item_id]) {
                              setLineErrors((prev) => {
                                const n = { ...prev };
                                delete n[draft.item_id];
                                return n;
                              });
                            }
                          }}
                          className={`sc-input font-mono-num ${
                            err?.received ? 'sc-input-error' : ''
                          }`}
                        />
                        {err?.received && (
                          <p className="mt-1 text-xs text-[#E94B55]">{err.received}</p>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={draft.actual_price}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLineDrafts((prev) =>
                              prev.map((d) =>
                                d.item_id === draft.item_id ? { ...d, actual_price: val } : d
                              )
                            );
                            if (lineErrors[draft.item_id]) {
                              setLineErrors((prev) => {
                                const n = { ...prev };
                                delete n[draft.item_id];
                                return n;
                              });
                            }
                          }}
                          className={`sc-input font-mono-num ${
                            err?.price ? 'sc-input-error' : ''
                          }`}
                        />
                        {err?.price && (
                          <p className="mt-1 text-xs text-[#E94B55]">{err.price}</p>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={draft.damaged_qty}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLineDrafts((prev) =>
                              prev.map((d) =>
                                d.item_id === draft.item_id ? { ...d, damaged_qty: val } : d
                              )
                            );
                            if (lineErrors[draft.item_id]) {
                              setLineErrors((prev) => {
                                const n = { ...prev };
                                delete n[draft.item_id];
                                return n;
                              });
                            }
                          }}
                          className={`sc-input font-mono-num ${
                            err?.damaged ? 'sc-input-error' : ''
                          }`}
                        />
                        {err?.damaged && (
                          <p className="mt-1 text-xs text-[#E94B55]">{err.damaged}</p>
                        )}
                      </td>
                      <td className="p-3 align-top text-right">
                        {!hasInput ? (
                          <span className="text-xs text-[#142C4E]/45">Awaiting count</span>
                        ) : previewLine ? (
                          <div className="space-y-1 flex flex-col items-end">
                            <div className="flex flex-wrap justify-end gap-1">
                              {previewLine.statuses.map((st) => (
                                <StatusBadge key={st} status={st} />
                              ))}
                            </div>
                            {previewLine.line_loss > 0 && (
                              <span className="text-xs font-mono-num font-bold text-[#E94B55]">
                                Est. loss: {formatCurrency(previewLine.line_loss)}
                              </span>
                            )}
                            {previewLine.outstanding_qty > 0 && (
                              <span className="text-xs font-mono-num text-[#2675D8]">
                                {previewLine.outstanding_qty} outstanding
                              </span>
                            )}
                            {previewLine.savings_value > 0 && (
                              <span className="text-xs font-mono-num text-[#16A36A]">
                                Savings: {formatCurrency(previewLine.savings_value)}
                              </span>
                            )}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Unordered Products Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#142C4E]">
                  Unordered Products (Optional)
                </h3>
                <p className="text-xs text-[#142C4E]/65">
                  Add any item that arrived in this shipment even though it was not on the original order.
                </p>
              </div>
              <button
                type="button"
                onClick={addUnorderedRow}
                className="sc-btn sc-btn-secondary"
              >
                <Plus className="w-4 h-4" />
                <span>Add Unordered Product</span>
              </button>
            </div>

            {unorderedDrafts.length > 0 && (
              <div className="overflow-x-auto border rounded-lg border-[#142C4E]/15">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr
                      className="text-xs font-semibold text-[#142C4E]/75 border-b"
                      style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                    >
                      <th className="py-2.5 px-3">Unordered Product Name *</th>
                      <th className="py-2.5 px-3 w-36">Received Qty *</th>
                      <th className="py-2.5 px-3 w-36">Unit Price ($) *</th>
                      <th className="py-2.5 px-3 w-32">Damaged Qty</th>
                      <th className="py-2.5 px-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#142C4E]/10">
                    {unorderedDrafts.map((u) => {
                      const err = lineErrors[u.key];
                      return (
                        <tr key={u.key}>
                          <td className="p-2.5 align-top">
                            <input
                              type="text"
                              value={u.product_name}
                              placeholder="Product name"
                              onChange={(e) =>
                                setUnorderedDrafts((prev) =>
                                  prev.map((row) =>
                                    row.key === u.key
                                      ? { ...row, product_name: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className={`sc-input ${err?.name ? 'sc-input-error' : ''}`}
                            />
                            {err?.name && (
                              <p className="mt-1 text-xs text-[#E94B55]">{err.name}</p>
                            )}
                          </td>
                          <td className="p-2.5 align-top">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={u.received_qty}
                              onChange={(e) =>
                                setUnorderedDrafts((prev) =>
                                  prev.map((row) =>
                                    row.key === u.key
                                      ? { ...row, received_qty: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className={`sc-input font-mono-num ${
                                err?.received ? 'sc-input-error' : ''
                              }`}
                            />
                            {err?.received && (
                              <p className="mt-1 text-xs text-[#E94B55]">{err.received}</p>
                            )}
                          </td>
                          <td className="p-2.5 align-top">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={u.actual_price}
                              onChange={(e) =>
                                setUnorderedDrafts((prev) =>
                                  prev.map((row) =>
                                    row.key === u.key
                                      ? { ...row, actual_price: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className={`sc-input font-mono-num ${
                                err?.price ? 'sc-input-error' : ''
                              }`}
                            />
                            {err?.price && (
                              <p className="mt-1 text-xs text-[#E94B55]">{err.price}</p>
                            )}
                          </td>
                          <td className="p-2.5 align-top">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={u.damaged_qty}
                              onChange={(e) =>
                                setUnorderedDrafts((prev) =>
                                  prev.map((row) =>
                                    row.key === u.key
                                      ? { ...row, damaged_qty: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className={`sc-input font-mono-num ${
                                err?.damaged ? 'sc-input-error' : ''
                              }`}
                            />
                            {err?.damaged && (
                              <p className="mt-1 text-xs text-[#E94B55]">{err.damaged}</p>
                            )}
                          </td>
                          <td className="p-2.5 align-middle text-center">
                            <button
                              type="button"
                              onClick={() => removeUnorderedRow(u.key)}
                              className="p-1.5 rounded-lg text-[#E94B55] hover:bg-[#E94B55]/10 cursor-pointer"
                              aria-label="Remove unordered row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Final Delivery Checkbox & Live Totals Footer */}
          <div
            className="p-4 rounded-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            style={{ backgroundColor: '#EAF1F9' }}
          >
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isFinal}
                onChange={(e) => setIsFinal(e.target.checked)}
                className="mt-1 w-4 h-4 rounded accent-[#2675D8]"
              />
              <div>
                <span className="text-sm font-bold text-[#142C4E] block">
                  This is the final delivery for this order
                </span>
                <span className="text-xs text-[#142C4E]/70">
                  Checked: marks the order Completed and flags any unreceived shortfall as Missing. Unchecked: marks Partially Received with shortfall kept as Outstanding.
                </span>
              </div>
            </label>

            <div className="flex items-center gap-6 shrink-0">
              <div className="text-right">
                <div className="text-xs text-[#142C4E]/65">Actual Delivery Total</div>
                <div className="text-lg font-bold font-mono-num text-[#142C4E]">
                  {formatCurrency(liveComparison?.actual_delivery_total || 0)}
                </div>
              </div>
              <button type="submit" className="sc-btn sc-btn-primary">
                <ClipboardCheck className="w-4 h-4" />
                <span>Verify Delivery</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Recent Checked Deliveries Reference */}
      {recentDeliveries.length > 0 && (
        <div className="sc-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#142C4E]/10">
            <h3 className="text-base font-bold text-[#142C4E]">Recent Checked Deliveries</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr
                  className="text-xs font-semibold text-[#142C4E]/70 border-b"
                  style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                >
                  <th className="py-3 px-4">Delivery ID</th>
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Actual Total</th>
                  <th className="py-3 px-4">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142C4E]/10">
                {recentDeliveries.map(({ delivery, supplier }) => (
                  <tr key={delivery.delivery_id}>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#142C4E]">
                      {delivery.delivery_id}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#2675D8] font-medium">
                      {delivery.po_id}
                    </td>
                    <td className="py-3 px-4 text-[#142C4E]">
                      {supplier?.name || 'Unknown Supplier'}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-[#142C4E]">
                      {delivery.delivery_date}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#142C4E]/75">
                      {delivery.is_final ? 'Final' : 'Partial'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#142C4E]">
                      {formatCurrency(delivery.actual_total)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={delivery.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Duplicate Delivery Warning Modal */}
      <ConfirmModal
        isOpen={duplicateConfirmOpen}
        title="Possible Duplicate Delivery"
        message="This looks like a duplicate delivery (same purchase order, same delivery date, and identical item quantities). Save anyway?"
        confirmLabel="Save Anyway"
        cancelLabel="Cancel"
        variant="primary"
        onConfirm={() => {
          if (pendingSubmitPayload) {
            finalizeSave(pendingSubmitPayload);
          }
        }}
        onCancel={() => {
          setDuplicateConfirmOpen(false);
          setPendingSubmitPayload(null);
        }}
      />
    </div>
  );
};
