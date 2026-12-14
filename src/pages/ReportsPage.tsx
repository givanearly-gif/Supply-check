import React, { useMemo } from 'react';
import { ChartConfiguration } from 'chart.js';
import { Download, Printer } from 'lucide-react';
import {
  Delivery,
  Discrepancy,
  PurchaseOrder,
  Supplier,
} from '../types/supplycheck';
import {
  computeDashboardMetrics,
  computeSupplierHistory,
  formatCurrency,
  getDiscrepancyTypeBreakdown,
} from '../utils/calculations';
import { ChartCanvas } from '../components/ChartCanvas';

interface ReportsPageProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  deliveries: Delivery[];
  discrepancies: Discrepancy[];
  onNotifySuccess: (msg: string) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  suppliers,
  purchaseOrders,
  deliveries,
  discrepancies,
  onNotifySuccess,
}) => {
  const metrics = useMemo(
    () => computeDashboardMetrics(purchaseOrders, deliveries, discrepancies),
    [purchaseOrders, deliveries, discrepancies]
  );

  const typeCounts = useMemo(
    () => getDiscrepancyTypeBreakdown(discrepancies),
    [discrepancies]
  );

  const supplierHistory = useMemo(
    () => computeSupplierHistory(suppliers, purchaseOrders, deliveries, discrepancies),
    [suppliers, purchaseOrders, deliveries, discrepancies]
  );

  // Chart 1: Discrepancies by type (doughnut)
  const typeChartConfig: ChartConfiguration = useMemo(() => {
    const labels = ['Missing', 'Damaged', 'Price', 'Over-delivery', 'Unordered'] as const;
    return {
      type: 'doughnut',
      data: {
        labels: [...labels],
        datasets: [
          {
            data: labels.map((l) => typeCounts[l]),
            backgroundColor: [
              '#E94B55',
              '#142C4E',
              '#2675D8',
              'rgba(38, 117, 216, 0.45)',
              'rgba(20, 44, 78, 0.45)',
            ],
            borderColor: '#FFFFFF',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#142C4E',
              padding: 12,
              usePointStyle: true,
            },
          },
        },
      },
    };
  }, [typeCounts]);

  // Chart 2: Financial loss by supplier (bar)
  const lossBySupplierConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: supplierHistory.map((row) => row.supplier.name),
        datasets: [
          {
            label: 'Estimated Loss ($)',
            data: supplierHistory.map((row) => row.totalLoss),
            backgroundColor: '#E94B55',
            borderRadius: 6,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${formatCurrency(Number(ctx.raw || 0))}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#142C4E' },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(20, 44, 78, 0.08)' },
            ticks: {
              color: '#142C4E',
              callback: (v) => `$${v}`,
            },
          },
        },
      },
    }),
    [supplierHistory]
  );

  // Chart 3: Resolved vs. unresolved (doughnut)
  const closedCount = metrics.resolvedIssues + metrics.refundedIssues;
  const resolvedChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'doughnut',
      data: {
        labels: ['Resolved / Refunded', 'Unresolved (Pending / Contacted)'],
        datasets: [
          {
            data: [closedCount, metrics.unresolvedIssues],
            backgroundColor: ['#16A36A', '#E94B55'],
            borderColor: '#FFFFFF',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#142C4E',
              padding: 12,
              usePointStyle: true,
            },
          },
        },
      },
    }),
    [closedCount, metrics.unresolvedIssues]
  );

  const handleExportCsv = () => {
    const header = [
      'Supplier ID',
      'Supplier Name',
      'Orders',
      'Deliveries',
      'Discrepancies',
      'Estimated Loss ($)',
      'Confirmed Refunds ($)',
      'Discrepancy Rate (%)',
    ];
    const rows = supplierHistory.map((r) => [
      r.supplier.supplier_id,
      `"${r.supplier.name.replace(/"/g, '""')}"`,
      r.ordersCount,
      r.deliveriesCount,
      r.discrepanciesCount,
      r.totalLoss.toFixed(2),
      r.confirmedRefunds.toFixed(2),
      r.discrepancyRate.toFixed(2),
    ]);

    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `supplycheck-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotifySuccess('Report exported to CSV.');
  };

  const handlePrint = () => {
    window.print();
  };

  const summaryCards = [
    {
      label: 'Total Purchase Orders',
      value: String(metrics.totalPurchaseOrders),
      color: '#142C4E',
    },
    {
      label: 'Total Verified Deliveries',
      value: `${metrics.verifiedDeliveries} / ${metrics.deliveriesChecked}`,
      color: '#16A36A',
    },
    {
      label: 'Total Discrepancies',
      value: String(metrics.discrepanciesDetected),
      color: metrics.discrepanciesDetected > 0 ? '#E94B55' : '#142C4E',
    },
    {
      label: 'Estimated Financial Losses',
      value: formatCurrency(metrics.estimatedFinancialLosses),
      color: metrics.estimatedFinancialLosses > 0 ? '#E94B55' : '#16A36A',
    },
    {
      label: 'Confirmed Refunds',
      value: formatCurrency(metrics.confirmedRefunds),
      color: '#16A36A',
    },
    {
      label: 'Resolved vs. Unresolved',
      value: `${closedCount} / ${metrics.unresolvedIssues}`,
      color: '#142C4E',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Export & Print Bar */}
      <div className="sc-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h2 className="text-base font-bold text-[#142C4E]">
            Supplier Performance & Loss Analytics
          </h2>
          <p className="text-xs text-[#142C4E]/65 mt-0.5">
            Calculated live from stored purchase orders, deliveries, and discrepancy statuses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="sc-btn sc-btn-secondary"
            disabled={supplierHistory.length === 0}
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button type="button" onClick={handlePrint} className="sc-btn sc-btn-primary">
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {summaryCards.map((c) => (
          <div key={c.label} className="sc-card p-5">
            <div className="text-xs font-medium text-[#142C4E]/70">{c.label}</div>
            <div className="mt-1.5 text-2xl font-bold font-mono-num" style={{ color: c.color }}>
              {c.value}
            </div>
          </div>
        ))}
      </div>

      {/* Three Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="sc-card p-6">
          <h3 className="text-base font-bold text-[#142C4E]">Discrepancies by Type</h3>
          <p className="text-xs text-[#142C4E]/65 mt-0.5 mb-4">
            Distribution of detected delivery problems
          </p>
          <ChartCanvas
            config={typeChartConfig}
            height={250}
            isEmpty={metrics.discrepanciesDetected === 0}
            emptyMessage="No discrepancies detected yet."
          />
        </div>

        <div className="sc-card p-6">
          <h3 className="text-base font-bold text-[#142C4E]">Financial Loss by Supplier</h3>
          <p className="text-xs text-[#142C4E]/65 mt-0.5 mb-4">
            Unrefunded estimated losses per supplier
          </p>
          <ChartCanvas
            config={lossBySupplierConfig}
            height={250}
            isEmpty={supplierHistory.length === 0}
            emptyMessage="Add suppliers and verify deliveries to view loss totals."
          />
        </div>

        <div className="sc-card p-6">
          <h3 className="text-base font-bold text-[#142C4E]">Resolved vs. Unresolved</h3>
          <p className="text-xs text-[#142C4E]/65 mt-0.5 mb-4">
            Complaint follow-up completion ratio
          </p>
          <ChartCanvas
            config={resolvedChartConfig}
            height={250}
            isEmpty={metrics.discrepanciesDetected === 0}
            emptyMessage="No discrepancy records to track."
          />
        </div>
      </div>

      {/* Supplier Discrepancy History Table */}
      <div className="sc-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#142C4E]/10">
          <h3 className="text-base font-bold text-[#142C4E]">Supplier Discrepancy History</h3>
          <p className="text-xs text-[#142C4E]/65 mt-0.5">
            Discrepancy rate measures the percentage of checked deliveries with at least one discrepancy.
          </p>
        </div>

        {supplierHistory.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#142C4E]/60">
            No supplier history available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr
                  className="text-xs font-semibold text-[#142C4E]/70 border-b"
                  style={{ backgroundColor: '#EAF1F9', borderColor: 'rgba(20, 44, 78, 0.1)' }}
                >
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Orders</th>
                  <th className="py-3 px-4 text-right">Deliveries</th>
                  <th className="py-3 px-4 text-right">Discrepancies</th>
                  <th className="py-3 px-4 text-right">Confirmed Refunds</th>
                  <th className="py-3 px-4 text-right">Total Loss</th>
                  <th className="py-3 px-4 text-right">Discrepancy Rate (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142C4E]/10">
                {supplierHistory.map((row) => (
                  <tr key={row.supplier.supplier_id} className="hover:bg-[#EAF1F9]/50">
                    <td className="py-3.5 px-4 font-semibold text-[#142C4E]">
                      {row.supplier.name}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">{row.ordersCount}</td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {row.deliveriesCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {row.discrepanciesCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-[#16A36A] font-medium">
                      {formatCurrency(row.confirmedRefunds)}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right font-mono-num font-bold"
                      style={{ color: row.totalLoss > 0 ? '#E94B55' : '#16A36A' }}
                    >
                      {formatCurrency(row.totalLoss)}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right font-mono-num font-semibold"
                      style={{ color: row.discrepancyRate > 0 ? '#E94B55' : '#16A36A' }}
                    >
                      {row.discrepancyRate.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
