import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import {
  Delivery,
  DeliveryItem,
  Discrepancy,
  DiscrepancyStatus,
  PurchaseOrder,
  PurchaseOrderItem,
  Supplier,
} from '../types/supplycheck';
import { formatCurrency, getDiscrepancyContext } from '../utils/calculations';
import { StatusBadge } from '../components/StatusBadge';

interface DiscrepancyManagementPageProps {
  discrepancies: Discrepancy[];
  deliveries: Delivery[];
  deliveryItems: DeliveryItem[];
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  suppliers: Supplier[];
  onUpdateDiscrepancy: (
    discrepancyId: string,
    status: DiscrepancyStatus,
    notes: string
  ) => void;
}

const ALL_STATUSES: DiscrepancyStatus[] = [
  'Pending',
  'Contacted Supplier',
  'Resolved',
  'Refunded',
];

export const DiscrepancyManagementPage: React.FC<DiscrepancyManagementPageProps> = ({
  discrepancies,
  deliveries,
  deliveryItems,
  purchaseOrders,
  purchaseOrderItems,
  suppliers,
  onUpdateDiscrepancy,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | DiscrepancyStatus>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Detail panel edit state
  const [editStatus, setEditStatus] = useState<DiscrepancyStatus>('Pending');
  const [editNotes, setEditNotes] = useState<string>('');

  const enriched = useMemo(() => {
    return [...discrepancies]
      .sort(
        (a, b) =>
          b.date_created.localeCompare(a.date_created) ||
          b.discrepancy_id.localeCompare(a.discrepancy_id)
      )
      .map((disc) => {
        const ctx = getDiscrepancyContext(
          disc,
          deliveries,
          deliveryItems,
          purchaseOrders,
          purchaseOrderItems,
          suppliers
        );
        return { discrepancy: disc, ...ctx };
      });
  }, [discrepancies, deliveries, deliveryItems, purchaseOrders, purchaseOrderItems, suppliers]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter((row) => {
      if (statusFilter !== 'ALL' && row.discrepancy.status !== statusFilter) return false;
      if (supplierFilter !== 'ALL' && row.supplier?.supplier_id !== supplierFilter)
        return false;
      if (!q) return true;
      return (
        row.discrepancy.discrepancy_id.toLowerCase().includes(q) ||
        (row.po?.po_id || '').toLowerCase().includes(q) ||
        (row.supplier?.name || '').toLowerCase().includes(q) ||
        (row.deliveryItem?.product_name || '').toLowerCase().includes(q) ||
        row.discrepancy.type.toLowerCase().includes(q)
      );
    });
  }, [enriched, statusFilter, supplierFilter, searchQuery]);

  const selectedEntry = useMemo(
    () => enriched.find((e) => e.discrepancy.discrepancy_id === selectedId) || null,
    [enriched, selectedId]
  );

  useEffect(() => {
    if (selectedEntry) {
      setEditStatus(selectedEntry.discrepancy.status);
      setEditNotes(selectedEntry.discrepancy.notes);
    }
  }, [selectedEntry]);

  const handleSaveDetail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry) return;
    onUpdateDiscrepancy(
      selectedEntry.discrepancy.discrepancy_id,
      editStatus,
      editNotes.trim()
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="sc-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#142C4E]/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, PO, product..."
              className="sc-input pl-9"
            />
          </div>

          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="sc-input sm:w-56"
            aria-label="Filter by supplier"
          >
            <option value="ALL">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.supplier_id} value={s.supplier_id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | DiscrepancyStatus)}
            className="sc-input sm:w-48"
            aria-label="Filter by discrepancy status"
          >
            <option value="ALL">All Statuses</option>
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs font-medium text-[#142C4E]/70 whitespace-nowrap">
          Showing <span className="font-mono-num font-bold text-[#142C4E]">{filtered.length}</span>{' '}
          of <span className="font-mono-num font-bold text-[#142C4E]">{discrepancies.length}</span>{' '}
          issues
        </div>
      </div>

      {/* Table + Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className={`sc-card overflow-hidden ${selectedEntry ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle2 className="w-10 h-10 mx-auto text-[#16A36A]" />
              <h3 className="mt-3 text-base font-bold text-[#142C4E]">
                {discrepancies.length === 0
                  ? 'No discrepancies recorded'
                  : 'No discrepancies match your filters'}
              </h3>
              <p className="mt-1 text-sm text-[#142C4E]/65">
                {discrepancies.length === 0
                  ? 'All verified deliveries matched their purchase orders cleanly.'
                  : 'Clear or adjust your status or supplier filters to view other records.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr
                    className="text-xs font-semibold text-[#142C4E]/70 border-b"
                    style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                  >
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">PO Number</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Financial Impact</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#142C4E]/10">
                  {filtered.map((entry) => {
                    const { discrepancy, po, supplier, deliveryItem } = entry;
                    const isSelected = selectedId === discrepancy.discrepancy_id;

                    return (
                      <tr
                        key={discrepancy.discrepancy_id}
                        onClick={() =>
                          setSelectedId(isSelected ? null : discrepancy.discrepancy_id)
                        }
                        className="cursor-pointer transition-colors hover:bg-[#EAF1F9]/60"
                        style={{
                          backgroundColor: isSelected ? 'rgba(38, 117, 216, 0.08)' : undefined,
                        }}
                      >
                        <td className="py-3.5 px-4 font-mono-num font-bold text-[#2675D8]">
                          {discrepancy.discrepancy_id}
                          {discrepancy.is_demo && (
                            <div className="text-[11px] font-sans font-normal text-[#142C4E]/55">
                              Demo
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-[#142C4E] font-medium">
                          {po?.po_id || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#142C4E]">
                          {supplier?.name || 'Unknown'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#142C4E]">
                          {deliveryItem?.product_name || '—'}
                          <div className="text-xs text-[#142C4E]/60 font-mono-num">
                            Qty affected: {discrepancy.quantity_affected}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={discrepancy.type} />
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num">
                          {discrepancy.financial_impact > 0 ? (
                            <span
                              className="font-bold"
                              style={{
                                color:
                                  discrepancy.status === 'Refunded' ? '#16A36A' : '#E94B55',
                              }}
                            >
                              {formatCurrency(discrepancy.financial_impact)}
                            </span>
                          ) : discrepancy.potential_extra_charge ? (
                            <span className="text-xs text-[#142C4E]/75">
                              Extra: {formatCurrency(discrepancy.potential_extra_charge)}
                            </span>
                          ) : (
                            <span className="text-[#142C4E]/60">$0.00</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={discrepancy.status} />
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-xs text-[#142C4E]/75 whitespace-nowrap">
                          {discrepancy.date_created}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Discrepancy Detail Panel */}
        {selectedEntry && (
          <div className="sc-card p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#142C4E]/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono-num font-bold text-[#142C4E]">
                    {selectedEntry.discrepancy.discrepancy_id}
                  </span>
                  <StatusBadge status={selectedEntry.discrepancy.type} />
                </div>
                <h3 className="text-base font-bold text-[#142C4E] mt-1">
                  {selectedEntry.deliveryItem?.product_name || 'Discrepancy Details'}
                </h3>
                <p className="text-xs text-[#142C4E]/65 mt-0.5">
                  {selectedEntry.supplier?.name} · {selectedEntry.po?.po_id} ·{' '}
                  {selectedEntry.delivery?.delivery_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg text-[#142C4E]/60 hover:text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
                aria-label="Close discrepancy details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Comparison Numbers */}
            <div
              className="p-4 rounded-lg grid grid-cols-2 gap-3 text-xs"
              style={{ backgroundColor: '#EAF1F9' }}
            >
              <div>
                <span className="text-[#142C4E]/65 block">Ordered Qty</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.poItem ? selectedEntry.poItem.expected_qty : 'Not Ordered'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Received Qty</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.deliveryItem?.received_qty ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Damaged Qty</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.deliveryItem?.damaged_qty ?? '—'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Good Qty</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.deliveryItem
                    ? selectedEntry.deliveryItem.received_qty -
                      selectedEntry.deliveryItem.damaged_qty
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Expected Price</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.poItem
                    ? formatCurrency(selectedEntry.poItem.expected_price)
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Actual Price</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.deliveryItem
                    ? formatCurrency(selectedEntry.deliveryItem.actual_price)
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">Affected Units</span>
                <span className="text-sm font-bold font-mono-num text-[#142C4E]">
                  {selectedEntry.discrepancy.quantity_affected}
                </span>
              </div>
              <div>
                <span className="text-[#142C4E]/65 block">
                  {selectedEntry.discrepancy.status === 'Refunded'
                    ? 'Refunded Amount'
                    : 'Estimated Loss'}
                </span>
                <span
                  className="text-sm font-bold font-mono-num"
                  style={{
                    color:
                      selectedEntry.discrepancy.status === 'Refunded'
                        ? '#16A36A'
                        : selectedEntry.discrepancy.financial_impact > 0
                        ? '#E94B55'
                        : '#142C4E',
                  }}
                >
                  {formatCurrency(selectedEntry.discrepancy.financial_impact)}
                </span>
              </div>
            </div>

            {selectedEntry.discrepancy.potential_extra_charge ? (
              <div className="text-xs text-[#142C4E]/80 px-3 py-2 rounded-lg border border-[#142C4E]/15">
                Informational: Potential extra charge for over-delivered or unordered items is{' '}
                <strong className="font-mono-num">
                  {formatCurrency(selectedEntry.discrepancy.potential_extra_charge)}
                </strong>
                . Not added to estimated financial losses unless billed.
              </div>
            ) : null}

            {/* Update Status & Notes Form */}
            <form onSubmit={handleSaveDetail} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                  Resolution Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as DiscrepancyStatus)}
                  className="sc-input"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-[#142C4E]/60">
                  Only issues marked <strong>Refunded</strong> are removed from Estimated Financial Losses.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                  Follow-up Notes
                </label>
                <textarea
                  rows={4}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Record supplier contact date, credit memo reference, or replacement agreement..."
                  className="sc-textarea"
                />
              </div>

              {selectedEntry.discrepancy.status_updated_at && (
                <div className="text-xs text-[#142C4E]/60">
                  Last updated:{' '}
                  <span className="font-mono-num">
                    {selectedEntry.discrepancy.status_updated_at}
                  </span>
                </div>
              )}

              <button type="submit" className="sc-btn sc-btn-primary w-full">
                Save Status & Notes
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
