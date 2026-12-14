import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  Delivery,
  Discrepancy,
  PurchaseOrder,
  Supplier,
} from '../types/supplycheck';
import { formatCurrency } from '../utils/calculations';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';

interface SuppliersPageProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  deliveries: Delivery[];
  discrepancies: Discrepancy[];
  onSaveSupplier: (
    data: Omit<Supplier, 'supplier_id'>,
    editingId?: string
  ) => void;
  onDeleteSupplier: (supplierId: string) => void;
  onNotifyError: (msg: string) => void;
}

interface SupplierFormState {
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
}

const EMPTY_FORM: SupplierFormState = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
};

export const SuppliersPage: React.FC<SuppliersPageProps> = ({
  suppliers,
  purchaseOrders,
  deliveries,
  discrepancies,
  onSaveSupplier,
  onDeleteSupplier,
  onNotifyError,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formState, setFormState] = useState<SupplierFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [confirmDeleteSupplier, setConfirmDeleteSupplier] = useState<Supplier | null>(null);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.contact_person.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.supplier_id.toLowerCase().includes(q)
    );
  }, [suppliers, searchQuery]);

  const supplierStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { orders: PurchaseOrder[]; discrepancyCount: number; totalLoss: number }
    >();
    for (const s of suppliers) {
      const orders = purchaseOrders.filter((po) => po.supplier_id === s.supplier_id);
      const poIds = new Set(orders.map((po) => po.po_id));
      const delIds = new Set(
        deliveries.filter((d) => poIds.has(d.po_id)).map((d) => d.delivery_id)
      );
      const supplierDiscs = discrepancies.filter((disc) => delIds.has(disc.delivery_id));
      const totalLoss = supplierDiscs
        .filter((d) => d.status !== 'Refunded')
        .reduce((sum, d) => sum + d.financial_impact, 0);
      map.set(s.supplier_id, {
        orders,
        discrepancyCount: supplierDiscs.length,
        totalLoss,
      });
    }
    return map;
  }, [suppliers, purchaseOrders, deliveries, discrepancies]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.supplier_id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const openAddForm = () => {
    setEditingSupplier(null);
    setFormState(EMPTY_FORM);
    setErrors({});
    setIsFormOpen(true);
  };

  const openEditForm = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormState({
      name: supplier.name,
      contact_person: supplier.contact_person,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address || '',
    });
    setErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; email?: string } = {};

    if (!formState.name.trim()) {
      nextErrors.name = 'Supplier name is required.';
    }
    if (formState.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formState.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSaveSupplier(
      {
        name: formState.name.trim(),
        contact_person: formState.contact_person.trim(),
        phone: formState.phone.trim(),
        email: formState.email.trim(),
        address: formState.address.trim() || undefined,
      },
      editingSupplier?.supplier_id
    );
    setIsFormOpen(false);
    setEditingSupplier(null);
    setFormState(EMPTY_FORM);
  };

  const handleDeleteRequest = (supplier: Supplier) => {
    const stats = supplierStatsMap.get(supplier.supplier_id);
    if (stats && stats.orders.length > 0) {
      onNotifyError('This supplier has purchase orders and cannot be deleted.');
      return;
    }
    setConfirmDeleteSupplier(supplier);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="sc-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-[#142C4E]/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search suppliers by name, contact, or email..."
            className="sc-input pl-9"
          />
        </div>
        <button type="button" onClick={openAddForm} className="sc-btn sc-btn-primary">
          <Plus className="w-4 h-4" />
          <span>Add Supplier</span>
        </button>
      </div>

      {/* Main layout: Table + Optional Detail Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className={`sc-card overflow-hidden ${selectedSupplier ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          {filteredSuppliers.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="w-10 h-10 mx-auto text-[#142C4E]/35" />
              <h3 className="mt-3 text-base font-bold text-[#142C4E]">
                {suppliers.length === 0 ? 'No suppliers added yet' : 'No matching suppliers'}
              </h3>
              <p className="mt-1 text-sm text-[#142C4E]/65">
                {suppliers.length === 0
                  ? 'Add your first supplier to begin creating purchase orders and checking deliveries.'
                  : 'Try adjusting your search query.'}
              </p>
              {suppliers.length === 0 && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="sc-btn sc-btn-primary mt-4"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Supplier</span>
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
                    <th className="py-3 px-4">Supplier Name</th>
                    <th className="py-3 px-4">Contact Person</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4 text-right">Orders</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#142C4E]/10 text-sm">
                  {filteredSuppliers.map((supplier) => {
                    const stats = supplierStatsMap.get(supplier.supplier_id);
                    const isSelected = selectedSupplierId === supplier.supplier_id;
                    return (
                      <tr
                        key={supplier.supplier_id}
                        className="transition-colors hover:bg-[#EAF1F9]/50"
                        style={{
                          backgroundColor: isSelected ? 'rgba(38, 117, 216, 0.06)' : undefined,
                        }}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSupplierId(isSelected ? null : supplier.supplier_id)
                            }
                            className="font-semibold text-[#2675D8] hover:underline text-left cursor-pointer"
                          >
                            {supplier.name}
                          </button>
                          <div className="text-xs text-[#142C4E]/55 font-mono-num mt-0.5">
                            {supplier.supplier_id}
                            {supplier.is_demo && ' · Demonstration Data'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#142C4E]">
                          {supplier.contact_person || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#142C4E] font-mono-num whitespace-nowrap">
                          {supplier.phone || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-[#142C4E]">{supplier.email || '—'}</td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-[#142C4E]">
                          {stats?.orders.length || 0}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditForm(supplier)}
                              className="p-2 rounded-lg text-[#2675D8] hover:bg-[#EAF1F9] transition-colors cursor-pointer"
                              aria-label={`Edit ${supplier.name}`}
                              title="Edit supplier"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRequest(supplier)}
                              className="p-2 rounded-lg text-[#E94B55] hover:bg-[#E94B55]/10 transition-colors cursor-pointer"
                              aria-label={`Delete ${supplier.name}`}
                              title="Delete supplier"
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

        {/* Supplier Record Detail Panel */}
        {selectedSupplier && (
          <div className="sc-card p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono-num text-[#142C4E]/60">
                  {selectedSupplier.supplier_id}
                  {selectedSupplier.is_demo && ' · Demonstration Data'}
                </div>
                <h3 className="text-lg font-bold text-[#142C4E] mt-0.5">
                  {selectedSupplier.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSupplierId(null)}
                className="p-1.5 rounded-lg text-[#142C4E]/60 hover:text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
                aria-label="Close supplier details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#142C4E]/10">
              <div>
                <div className="text-xs text-[#142C4E]/60">Purchase Orders</div>
                <div className="text-xl font-bold font-mono-num text-[#142C4E]">
                  {supplierStatsMap.get(selectedSupplier.supplier_id)?.orders.length || 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#142C4E]/60">Discrepancies</div>
                <div
                  className="text-xl font-bold font-mono-num"
                  style={{
                    color:
                      (supplierStatsMap.get(selectedSupplier.supplier_id)?.discrepancyCount || 0) >
                      0
                        ? '#E94B55'
                        : '#16A36A',
                  }}
                >
                  {supplierStatsMap.get(selectedSupplier.supplier_id)?.discrepancyCount || 0}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#142C4E]/10 text-sm">
              <div>
                <span className="text-xs text-[#142C4E]/60 block">Contact Person</span>
                <span className="text-[#142C4E] font-medium">
                  {selectedSupplier.contact_person || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#142C4E]/60 block">Phone</span>
                <span className="text-[#142C4E] font-mono-num">
                  {selectedSupplier.phone || 'Not specified'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#142C4E]/60 block">Email</span>
                <span className="text-[#142C4E]">
                  {selectedSupplier.email || 'Not specified'}
                </span>
              </div>
              {selectedSupplier.address && (
                <div>
                  <span className="text-xs text-[#142C4E]/60 block">Address</span>
                  <span className="text-[#142C4E]">{selectedSupplier.address}</span>
                </div>
              )}
              <div>
                <span className="text-xs text-[#142C4E]/60 block">Estimated Unrefunded Loss</span>
                <span className="text-[#E94B55] font-bold font-mono-num">
                  {formatCurrency(
                    supplierStatsMap.get(selectedSupplier.supplier_id)?.totalLoss || 0
                  )}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-[#142C4E]/10">
              <div className="text-xs font-semibold text-[#142C4E]/70 mb-2">
                Purchase Order History
              </div>
              {(supplierStatsMap.get(selectedSupplier.supplier_id)?.orders.length || 0) === 0 ? (
                <p className="text-xs text-[#142C4E]/60">No purchase orders placed yet.</p>
              ) : (
                <ul className="space-y-2">
                  {supplierStatsMap.get(selectedSupplier.supplier_id)?.orders.map((po) => (
                    <li
                      key={po.po_id}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[#142C4E]/10 last:border-b-0"
                    >
                      <div>
                        <span className="font-mono-num font-semibold text-[#142C4E]">
                          {po.po_id}
                        </span>
                        <span className="text-[#142C4E]/60 ml-2 font-mono-num">
                          {po.order_date}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-semibold text-[#142C4E]">
                          {formatCurrency(po.expected_total)}
                        </span>
                        <StatusBadge status={po.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Supplier Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(20, 44, 78, 0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="supplier-form-title"
        >
          <div className="sc-card w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#142C4E]/10">
              <h3 id="supplier-form-title" className="text-lg font-bold text-[#142C4E]">
                {editingSupplier ? `Edit Supplier (${editingSupplier.supplier_id})` : 'Add New Supplier'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg text-[#142C4E]/60 hover:text-[#142C4E] hover:bg-[#EAF1F9] cursor-pointer"
                aria-label="Close form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                  Supplier Name <span className="text-[#E94B55]">*</span>
                </label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, name: e.target.value }));
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="e.g., FreshFarm Foods"
                  className={`sc-input ${errors.name ? 'sc-input-error' : ''}`}
                />
                {errors.name && (
                  <p className="mt-1 text-xs font-medium text-[#E94B55]">{errors.name}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={formState.contact_person}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, contact_person: e.target.value }))
                    }
                    placeholder="e.g., Elena Vance"
                    className="sc-input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={formState.phone}
                    onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="e.g., (503) 555-0142"
                    className="sc-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={formState.email}
                  onChange={(e) => {
                    setFormState((p) => ({ ...p, email: e.target.value }));
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="e.g., orders@supplier.com"
                  className={`sc-input ${errors.email ? 'sc-input-error' : ''}`}
                />
                {errors.email && (
                  <p className="mt-1 text-xs font-medium text-[#E94B55]">{errors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#142C4E] mb-1.5">
                  Address (optional)
                </label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) => setFormState((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Street address, city"
                  className="sc-input"
                />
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
                  {editingSupplier ? 'Save Changes' : 'Add Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDeleteSupplier)}
        title="Delete Supplier"
        message={
          confirmDeleteSupplier
            ? `Are you sure you want to delete "${confirmDeleteSupplier.name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Supplier"
        variant="danger"
        onConfirm={() => {
          if (confirmDeleteSupplier) {
            onDeleteSupplier(confirmDeleteSupplier.supplier_id);
            if (selectedSupplierId === confirmDeleteSupplier.supplier_id) {
              setSelectedSupplierId(null);
            }
          }
          setConfirmDeleteSupplier(null);
        }}
        onCancel={() => setConfirmDeleteSupplier(null)}
      />
    </div>
  );
};
