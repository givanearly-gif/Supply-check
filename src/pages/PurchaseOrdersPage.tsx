import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Edit2,
  Eye,
  FileText,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Delivery,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  Supplier,
} from '../types/supplycheck';
import { calculateExpectedOrderTotal, formatCurrency, round2 } from '../utils/calculations';
import { getTodayISO } from '../utils/storage';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';

interface PurchaseOrdersPageProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  deliveries: Delivery[];
  onSavePurchaseOrder: (
    data: {
      supplier_id: string;
      order_date: string;
      items: Array<{ product_name: string; expected_qty: number; expected_price: number }>;
    },
    editingPoId?: string
  ) => void;
  onDeletePurchaseOrder: (poId: string) => void;
  onStartVerifyDelivery: (poId: string) => void;
  onNotifyError: (msg: string) => void;
}

interface DraftItemRow {
  key: string;
  product_name: string;
  expected_qty: string;
  expected_price: string;
}

function makeEmptyRow(idx: number): DraftItemRow {
  return {
    key: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    product_name: '',
    expected_qty: '1',
    expected_price: '0.00',
  };
}

export const PurchaseOrdersPage: React.FC<PurchaseOrdersPageProps> = ({
  suppliers,
  purchaseOrders,
  purchaseOrderItems,
  deliveries,
  onSavePurchaseOrder,
  onDeletePurchaseOrder,
  onStartVerifyDelivery,
  onNotifyError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PurchaseOrderStatus>('ALL');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null);
  const [viewingPo, setViewingPo] = useState<PurchaseOrder | null>(null);
  const [confirmDeletePo, setConfirmDeletePo] = useState<PurchaseOrder | null>(null);

  // Form state
  const [supplierId, setSupplierId] = useState('');
  const [orderDate, setOrderDate] = useState(getTodayISO());
  const [itemRows, setItemRows] = useState<DraftItemRow[]>([makeEmptyRow(0)]);
  const [formErrors, setFormErrors] = useState<{
    supplierId?: string;
    orderDate?: string;
    items?: string;
    rowErrors: Record<string, { name?: string; qty?: string; price?: string }>;
  }>({ rowErrors: {} });

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.supplier_id, s])),
    [suppliers]
  );

  const deliveriesCountByPo = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of deliveries) {
      map.set(d.po_id, (map.get(d.po_id) || 0) + 1);
    }
    return map;
  }, [deliveries]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...purchaseOrders]
      .sort((a, b) => b.order_date.localeCompare(a.order_date) || b.po_id.localeCompare(a.po_id))
      .filter((po) => {
        if (statusFilter !== 'ALL' && po.status !== statusFilter) return false;
        if (!q) return true;
        const supName = supplierMap.get(po.supplier_id)?.name.toLowerCase() || '';
        return po.po_id.toLowerCase().includes(q) || supName.includes(q);
      });
  }, [purchaseOrders, searchQuery, statusFilter, supplierMap]);

  const liveOrderTotal = useMemo(() => {
    return calculateExpectedOrderTotal(
      itemRows.map((r) => ({
        expected_qty: Math.max(0, Number(r.expected_qty) || 0),
        expected_price: Math.max(0, Number(r.expected_price) || 0),
      }))
    );
  }, [itemRows]);

  const openCreateForm = () => {
    if (suppliers.length === 0) {
      onNotifyError('Please add at least one supplier before creating a purchase order.');
      return;
    }
    setEditingPo(null);
    setSupplierId(suppliers[0]?.supplier_id || '');
    setOrderDate(getTodayISO());
    setItemRows([makeEmptyRow(0)]);
    setFormErrors({ rowErrors: {} });
    setIsFormOpen(true);
  };

  const openEditForm = (po: PurchaseOrder) => {
    const hasDeliveries = (deliveriesCountByPo.get(po.po_id) || 0) > 0;
    if (hasDeliveries) {
      onNotifyError(
        `Order ${po.po_id} already has deliveries recorded, so its items are locked from editing.`
      );
      return;
    }
    const items = purchaseOrderItems.filter((i) => i.po_id === po.po_id);
    setEditingPo(po);
    setSupplierId(po.supplier_id);
    setOrderDate(po.order_date);
    setItemRows(
      items.length > 0
        ? items.map((item, idx) => ({
            key: `edit-${item.item_id}-${idx}`,
            product_name: item.product_name,
            expected_qty: String(item.expected_qty),
            expected_price: String(item.expected_price),
          }))
        : [makeEmptyRow(0)]
    );
    setFormErrors({ rowErrors: {} });
    setIsFormOpen(true);
  };

  const handleDeleteRequest = (po: PurchaseOrder) => {
    const hasDeliveries = (deliveriesCountByPo.get(po.po_id) || 0) > 0;
    if (hasDeliveries) {
      onNotifyError(
        `Order ${po.po_id} already has deliveries and cannot be deleted.`
      );
      return;
    }
    setConfirmDeletePo(po);
  };

  const addProductRow = () => {
    setItemRows((prev) => [...prev, makeEmptyRow(prev.length)]);
  };

  const removeProductRow = (key: string) => {
    if (itemRows.length <= 1) {
      setFormErrors((prev) => ({
        ...prev,
        items: 'A purchase order must contain at least one product.',
      }));
      return;
    }
    setItemRows((prev) => prev.filter((r) => r.key !== key));
  };

  const updateRow = (key: string, field: keyof DraftItemRow, value: string) => {
    setItemRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
    setFormErrors((prev) => {
      const nextRowErrors = { ...prev.rowErrors };
      delete nextRowErrors[key];
      return { ...prev, items: undefined, rowErrors: nextRowErrors };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof formErrors = { rowErrors: {} };
    let hasError = false;

    if (!supplierId) {
      nextErrors.supplierId = 'Please select a supplier.';
      hasError = true;
    }
    if (!orderDate) {
      nextErrors.orderDate = 'Please select an order date.';
      hasError = true;
    }
    if (itemRows.length === 0) {
      nextErrors.items = 'Add at least one product.';
      hasError = true;
    }

    const parsedItems: Array<{
      product_name: string;
      expected_qty: number;
      expected_price: number;
    }> = [];

    for (const row of itemRows) {
      const rowErr: { name?: string; qty?: string; price?: string } = {};
      const qty = Number(row.expected_qty);
      const price = Number(row.expected_price);

      if (!row.product_name.trim()) {
        rowErr.name = 'Product name required';
        hasError = true;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        rowErr.qty = 'Qty > 0';
        hasError = true;
      }
      if (row.expected_price.trim() === '' || !Number.isFinite(price) || price < 0) {
        rowErr.price = 'Price ≥ 0';
        hasError = true;
      }

      if (Object.keys(rowErr).length > 0) {
        nextErrors.rowErrors[row.key] = rowErr;
      } else {
        parsedItems.push({
          product_name: row.product_name.trim(),
          expected_qty: round2(qty),
          expected_price: round2(price),
        });
      }
    }

    if (hasError) {
      setFormErrors(nextErrors);
      return;
    }

    onSavePurchaseOrder(
      {
        supplier_id: supplierId,
        order_date: orderDate,
        items: parsedItems,
      },
      editingPo?.po_id
    );
    setIsFormOpen(false);
    setEditingPo(null);
  };

  const viewingPoItems = useMemo(
    () =>
      viewingPo
        ? purchaseOrderItems.filter((item) => item.po_id === viewingPo.po_id)
        : [],
    [viewingPo, purchaseOrderItems]
  );

  const viewingPoDeliveries = useMemo(
    () =>
      viewingPo
        ? deliveries.filter((d) => d.po_id === viewingPo.po_id)
        : [],
    [viewingPo, deliveries]
  );

  return (
    <div className="space-y-6">
      {/* Filter & Action Toolbar */}
      <div className="sc-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#142C4E]/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by PO number or supplier..."
              className="sc-input pl-9"
            />
          </div>

          <div
            className="inline-flex items-center p-1 rounded-lg overflow-x-auto"
            style={{ backgroundColor: '#EAF1F9' }}
            role="group"
            aria-label="Filter purchase orders by status"
          >
            {(['ALL', 'Open', 'Partially Received', 'Completed'] as const).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? '#FFFFFF' : 'transparent',
                    color: active ? '#142C4E' : 'rgba(20, 44, 78, 0.7)',
                    boxShadow: active ? '0 1px 3px rgba(20, 44, 78, 0.08)' : 'none',
                  }}
                >
                  {status === 'ALL' ? 'All Orders' : status}
                </button>
              );
            })}
          </div>
        </div>

        <button type="button" onClick={openCreateForm} className="sc-btn sc-btn-primary">
          <Plus className="w-4 h-4" />
          <span>Create Purchase Order</span>
        </button>
      </div>

      {/* Purchase Orders Table */}
      <div className="sc-card overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-10 h-10 mx-auto text-[#142C4E]/35" />
            <h3 className="mt-3 text-base font-bold text-[#142C4E]">
              {purchaseOrders.length === 0
                ? 'No purchase orders created yet'
                : 'No purchase orders match your filter'}
            </h3>
            <p className="mt-1 text-sm text-[#142C4E]/65">
              {purchaseOrders.length === 0
                ? 'Create a purchase order with expected products and unit prices before goods arrive.'
                : 'Adjust your search or status filter to view orders.'}
            </p>
            {purchaseOrders.length === 0 && (
              <button
                type="button"
                onClick={openCreateForm}
                className="sc-btn sc-btn-primary mt-4"
              >
                <Plus className="w-4 h-4" />
                <span>Create Purchase Order</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className="border-b text-xs font-semibold text-[#142C4E]/70"
                  style={{ borderColor: 'rgba(20, 44, 78, 0.1)', backgroundColor: '#EAF1F9' }}
                >
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Order Date</th>
                  <th className="py-3 px-4 text-right">Items</th>
                  <th className="py-3 px-4 text-right">Expected Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142C4E]/10 text-sm">
                {filteredOrders.map((po) => {
                  const supplier = supplierMap.get(po.supplier_id);
                  const itemCount = purchaseOrderItems.filter((i) => i.po_id === po.po_id).length;
                  const deliveryCount = deliveriesCountByPo.get(po.po_id) || 0;
                  const locked = deliveryCount > 0;

                  return (
                    <tr key={po.po_id} className="hover:bg-[#EAF1F9]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setViewingPo(po)}
                          className="font-mono-num font-bold text-[#2675D8] hover:underline cursor-pointer"
                        >
                          {po.po_id}
                        </button>
                        {po.is_demo && (
                          <div className="text-[11px] text-[#142C4E]/55">Demonstration Data</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#142C4E]">
                        {supplier ? supplier.name : 'Unknown Supplier'}
                      </td>
                      <td className="py-3.5 px-4 font-mono-num text-[#142C4E] whitespace-nowrap">
                        {po.order_date}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-[#142C4E]">
                        {itemCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#142C4E]">
                        {formatCurrency(po.expected_total)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={po.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingPo(po)}
                            className="p-2 rounded-lg text-[#142C4E]/75 hover:text-[#142C4E] hover:bg-[#EAF1F9] transition-colors cursor-pointer"
                            title="View order details"
                            aria-label={`View ${po.po_id}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {po.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => onStartVerifyDelivery(po.po_id)}
                              className="p-2 rounded-lg text-[#16A36A] hover:bg-[#16A36A]/10 transition-colors cursor-pointer"
                              title="Verify delivery for this order"
                              aria-label={`Verify delivery for ${po.po_id}`}
                            >
                              <ClipboardCheck className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditForm(po)}
                            className="p-2 rounded-lg transition-colors cursor-pointer"
                            style={{
                              color: locked ? 'rgba(20, 44, 78, 0.3)' : '#2675D8',
                            }}
                            title={
                              locked
                                ? 'Locked: deliveries already recorded'
                                : 'Edit purchase order'
                            }
                            aria-label={`Edit ${po.po_id}`}
                          >
                            {locked ? <Lock className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(po)}
                            className="p-2 rounded-lg transition-colors cursor-pointer"
                            style={{
                              color: locked ? 'rgba(20, 44, 78, 0.3)' : '#E94B55',
                            }}
                            title={
                              locked
                                ? 'Cannot delete order with recorded deliveries'
                                : 'Delete purchase order'
                            }
                            aria-label={`Delete ${po.po_id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit PO Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(20, 44, 78, 0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="po-form-title"
        >
          <div className="sc-card w-full max-w-3xl p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-[#142C4E]/10">
              <h3 id="po-form-title" className="text-lg font-bold text-[#142C4E]">
                {editingPo
                  ? `Edit Purchase Order (${editingPo.po_id})`
                  : 'Create New Purchase Order'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg text-[#142C4E]/60 hover:text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
                aria-label="Close purchase order form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                    Supplier <span className="text-[#E94B55]">*</span>
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      setSupplierId(e.target.value);
                      if (formErrors.supplierId)
                        setFormErrors((p) => ({ ...p, supplierId: undefined }));
                    }}
                    className={`sc-input ${formErrors.supplierId ? 'sc-input-error' : ''}`}
                  >
                    <option value="">Select supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.supplier_id} value={s.supplier_id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.supplierId && (
                    <p className="mt-1 text-xs font-medium text-[#E94B55]">
                      {formErrors.supplierId}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                    Order Date <span className="text-[#E94B55]">*</span>
                  </label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => {
                      setOrderDate(e.target.value);
                      if (formErrors.orderDate)
                        setFormErrors((p) => ({ ...p, orderDate: undefined }));
                    }}
                    className={`sc-input ${formErrors.orderDate ? 'sc-input-error' : ''}`}
                  />
                  {formErrors.orderDate && (
                    <p className="mt-1 text-xs font-medium text-[#E94B55]">
                      {formErrors.orderDate}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold text-[#142C4E]">
                    Ordered Products <span className="text-[#E94B55]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={addProductRow}
                    className="text-xs font-semibold text-[#2675D8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Product</span>
                  </button>
                </div>

                {formErrors.items && (
                  <p className="mb-2 text-xs font-medium text-[#E94B55]">{formErrors.items}</p>
                )}

                <div className="overflow-x-auto border rounded-lg border-[#142C4E]/15">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr
                        className="text-xs font-semibold text-[#142C4E]/75 border-b"
                        style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                      >
                        <th className="py-2.5 px-3">Product Name</th>
                        <th className="py-2.5 px-3 w-32">Expected Qty</th>
                        <th className="py-2.5 px-3 w-36">Unit Price ($)</th>
                        <th className="py-2.5 px-3 w-32 text-right">Line Total</th>
                        <th className="py-2.5 px-2 w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#142C4E]/10">
                      {itemRows.map((row) => {
                        const rowErr = formErrors.rowErrors[row.key];
                        const lineTotal = round2(
                          Math.max(0, Number(row.expected_qty) || 0) *
                            Math.max(0, Number(row.expected_price) || 0)
                        );
                        return (
                          <tr key={row.key}>
                            <td className="p-2.5 align-top">
                              <input
                                type="text"
                                value={row.product_name}
                                onChange={(e) =>
                                  updateRow(row.key, 'product_name', e.target.value)
                                }
                                placeholder="e.g., Coffee beans (1kg)"
                                className={`sc-input ${rowErr?.name ? 'sc-input-error' : ''}`}
                              />
                              {rowErr?.name && (
                                <p className="mt-1 text-xs text-[#E94B55]">{rowErr.name}</p>
                              )}
                            </td>
                            <td className="p-2.5 align-top">
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                value={row.expected_qty}
                                onChange={(e) =>
                                  updateRow(row.key, 'expected_qty', e.target.value)
                                }
                                className={`sc-input font-mono-num ${
                                  rowErr?.qty ? 'sc-input-error' : ''
                                }`}
                              />
                              {rowErr?.qty && (
                                <p className="mt-1 text-xs text-[#E94B55]">{rowErr.qty}</p>
                              )}
                            </td>
                            <td className="p-2.5 align-top">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.expected_price}
                                onChange={(e) =>
                                  updateRow(row.key, 'expected_price', e.target.value)
                                }
                                className={`sc-input font-mono-num ${
                                  rowErr?.price ? 'sc-input-error' : ''
                                }`}
                              />
                              {rowErr?.price && (
                                <p className="mt-1 text-xs text-[#E94B55]">{rowErr.price}</p>
                              )}
                            </td>
                            <td className="p-2.5 align-middle text-right font-mono-num font-semibold text-[#142C4E]">
                              {formatCurrency(lineTotal)}
                            </td>
                            <td className="p-2.5 align-middle text-center">
                              <button
                                type="button"
                                onClick={() => removeProductRow(row.key)}
                                className="p-1.5 rounded-lg text-[#E94B55] hover:bg-[#E94B55]/10 transition-colors cursor-pointer"
                                title="Remove product row"
                                aria-label="Remove product row"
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
              </div>

              <div
                className="flex items-center justify-between p-4 rounded-lg"
                style={{ backgroundColor: '#EAF1F9' }}
              >
                <span className="text-sm font-semibold text-[#142C4E]">
                  Expected Order Total
                </span>
                <span className="text-xl font-bold font-mono-num text-[#142C4E]">
                  {formatCurrency(liveOrderTotal)}
                </span>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#142C4E]/10">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="sc-btn sc-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="sc-btn sc-btn-primary">
                  {editingPo ? 'Save Order Changes' : 'Save Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View PO Modal */}
      {viewingPo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(20, 44, 78, 0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="po-view-title"
        >
          <div className="sc-card w-full max-w-2xl p-6 my-8 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#142C4E]/10">
              <div>
                <div className="flex items-center gap-3">
                  <h3 id="po-view-title" className="text-lg font-bold font-mono-num text-[#142C4E]">
                    {viewingPo.po_id}
                  </h3>
                  <StatusBadge status={viewingPo.status} />
                </div>
                <p className="text-sm text-[#142C4E]/70 mt-1">
                  {supplierMap.get(viewingPo.supplier_id)?.name || 'Unknown Supplier'} · Ordered{' '}
                  <span className="font-mono-num">{viewingPo.order_date}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingPo(null)}
                className="p-1.5 rounded-lg text-[#142C4E]/60 hover:text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
                aria-label="Close purchase order view"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#142C4E] mb-2">Ordered Line Items</h4>
              <div className="overflow-x-auto border rounded-lg border-[#142C4E]/15">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr
                      className="text-xs font-semibold text-[#142C4E]/70 border-b"
                      style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                    >
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Expected Qty</th>
                      <th className="py-2.5 px-3 text-right">Expected Price</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#142C4E]/10">
                    {viewingPoItems.map((item) => (
                      <tr key={item.item_id}>
                        <td className="py-2.5 px-3 font-medium text-[#142C4E]">
                          {item.product_name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {item.expected_qty}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {formatCurrency(item.expected_price)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                          {formatCurrency(item.expected_qty * item.expected_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex justify-end text-sm font-bold text-[#142C4E]">
                Expected Total:{' '}
                <span className="font-mono-num ml-2">
                  {formatCurrency(viewingPo.expected_total)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#142C4E] mb-2">Recorded Deliveries</h4>
              {viewingPoDeliveries.length === 0 ? (
                <p className="text-xs text-[#142C4E]/60">
                  No deliveries have been checked for this order yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#142C4E]/10 border rounded-lg border-[#142C4E]/15">
                  {viewingPoDeliveries.map((del) => (
                    <li
                      key={del.delivery_id}
                      className="px-3 py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <span className="font-mono-num font-semibold text-[#142C4E]">
                          {del.delivery_id}
                        </span>
                        <span className="text-xs text-[#142C4E]/65 ml-2 font-mono-num">
                          {del.delivery_date}
                          {del.is_final ? ' · Final Delivery' : ' · Partial Delivery'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-sm font-semibold">
                          {formatCurrency(del.actual_total)}
                        </span>
                        <StatusBadge status={del.result} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#142C4E]/10">
              <button
                type="button"
                onClick={() => setViewingPo(null)}
                className="sc-btn sc-btn-secondary"
              >
                Close
              </button>
              {viewingPo.status !== 'Completed' && (
                <button
                  type="button"
                  onClick={() => {
                    const id = viewingPo.po_id;
                    setViewingPo(null);
                    onStartVerifyDelivery(id);
                  }}
                  className="sc-btn sc-btn-primary"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>Verify Delivery</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDeletePo)}
        title="Delete Purchase Order"
        message={
          confirmDeletePo
            ? `Are you sure you want to delete purchase order ${confirmDeletePo.po_id}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Order"
        variant="danger"
        onConfirm={() => {
          if (confirmDeletePo) {
            onDeletePurchaseOrder(confirmDeletePo.po_id);
          }
          setConfirmDeletePo(null);
        }}
        onCancel={() => setConfirmDeletePo(null)}
      />
    </div>
  );
};
