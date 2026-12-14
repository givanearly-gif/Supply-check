import React, { useMemo } from 'react';
import { ChartConfiguration } from 'chart.js';
import { ArrowRight, CheckCircle2, ClipboardCheck, FilePlus2, AlertTriangle } from 'lucide-react';
import {
  ActivityLogEntry,
  Delivery,
  Discrepancy,
  PageId,
  PurchaseOrder,
} from '../types/supplycheck';
import {
  computeDashboardMetrics,
  formatCurrency,
  getMonthlyOrderValues,
} from '../utils/calculations';
import { ChartCanvas } from '../components/ChartCanvas';

interface DashboardPageProps {
  purchaseOrders: PurchaseOrder[];
  deliveries: Delivery[];
  discrepancies: Discrepancy[];
  activityLog: ActivityLogEntry[];
  onNavigate: (page: PageId) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  purchaseOrders,
  deliveries,
  discrepancies,
  activityLog,
  onNavigate,
}) => {
  const metrics = useMemo(
    () => computeDashboardMetrics(purchaseOrders, deliveries, discrepancies),
    [purchaseOrders, deliveries, discrepancies]
  );

  const monthlyData = useMemo(
    () => getMonthlyOrderValues(purchaseOrders),
    [purchaseOrders]
  );

  const recentActivities = useMemo(() => {
    return [...activityLog]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 8);
  }, [activityLog]);

  const barConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: monthlyData.map((m) => m.month),
        datasets: [
          {
            label: 'Purchase Order Value ($)',
            data: monthlyData.map((m) => m.total),
            backgroundColor: '#2675D8',
            borderRadius: 6,
            maxBarThickness: 44,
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
    [monthlyData]
  );

  const doughnutConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'doughnut',
      data: {
        labels: ['Verified Deliveries', 'With Discrepancies'],
        datasets: [
          {
            data: [metrics.verifiedDeliveries, metrics.discrepancyDeliveries],
            backgroundColor: ['#16A36A', '#E94B55'],
            borderColor: '#FFFFFF',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#142C4E',
              padding: 16,
              usePointStyle: true,
            },
          },
        },
      },
    }),
    [metrics.verifiedDeliveries, metrics.discrepancyDeliveries]
  );

  const summaryCards = [
    {
      label: 'Total Purchase Orders',
      value: String(metrics.totalPurchaseOrders),
      subtext: `${purchaseOrders.filter((p) => p.status !== 'Completed').length} awaiting completion`,
      valueColor: '#142C4E',
    },
    {
      label: 'Deliveries Checked',
      value: String(metrics.deliveriesChecked),
      subtext: 'Completed inspections',
      valueColor: '#142C4E',
    },
    {
      label: 'Discrepancies Detected',
      value: String(metrics.discrepanciesDetected),
      subtext: `${metrics.resolvedIssues + metrics.refundedIssues} closed`,
      valueColor: metrics.discrepanciesDetected > 0 ? '#E94B55' : '#142C4E',
    },
    {
      label: 'Unresolved Issues',
      value: String(metrics.unresolvedIssues),
      subtext: 'Pending or contacted',
      valueColor: metrics.unresolvedIssues > 0 ? '#E94B55' : '#16A36A',
    },
    {
      label: 'Estimated Financial Losses',
      value: formatCurrency(metrics.estimatedFinancialLosses),
      subtext:
        metrics.confirmedRefunds > 0
          ? `${formatCurrency(metrics.confirmedRefunds)} confirmed refunded`
          : 'Excludes refunded items',
      valueColor: metrics.estimatedFinancialLosses > 0 ? '#E94B55' : '#16A36A',
    },
    {
      label: 'Verified Deliveries',
      value: String(metrics.verifiedDeliveries),
      subtext: 'Matched order with 0 issues',
      valueColor: '#16A36A',
    },
  ];

  const openPoCount = purchaseOrders.filter((p) => p.status !== 'Completed').length;

  return (
    <div className="space-y-6">
      {/* Action banner */}
      <div className="sc-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#142C4E]">
            Every Delivery Accounted For. Every Purchase Verified.
          </h2>
          <p className="text-sm text-[#142C4E]/70 mt-0.5">
            {openPoCount > 0
              ? `You have ${openPoCount} purchase ${openPoCount === 1 ? 'order' : 'orders'} ready for delivery verification.`
              : 'All current purchase orders are verified. Create a new purchase order when ordering stock.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('purchase-orders')}
            className="sc-btn sc-btn-secondary"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>New Purchase Order</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('delivery-verification')}
            className="sc-btn sc-btn-primary"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Verify Delivery</span>
          </button>
        </div>
      </div>

      {/* Six Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="sc-card p-5">
            <div className="text-sm font-medium text-[#142C4E]/70">{card.label}</div>
            <div
              className="mt-2 text-2xl font-bold font-mono-num"
              style={{ color: card.valueColor }}
            >
              {card.value}
            </div>
            <div className="mt-1.5 text-xs text-[#142C4E]/60">{card.subtext}</div>
          </div>
        ))}
      </div>

      {/* Purchasing Statistics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="sc-card p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#142C4E]">
                Purchase Order Value by Month
              </h3>
              <p className="text-xs text-[#142C4E]/65 mt-0.5">
                Sum of expected order totals grouped by order month
              </p>
            </div>
          </div>
          <ChartCanvas
            config={barConfig}
            height={260}
            isEmpty={monthlyData.length === 0}
            emptyMessage="Create purchase orders to see monthly purchasing volume."
          />
        </div>

        <div className="sc-card p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-[#142C4E]">
              Verified vs. With Discrepancies
            </h3>
            <p className="text-xs text-[#142C4E]/65 mt-0.5">
              Outcome across {metrics.deliveriesChecked} checked{' '}
              {metrics.deliveriesChecked === 1 ? 'delivery' : 'deliveries'}
            </p>
          </div>
          <ChartCanvas
            config={doughnutConfig}
            height={260}
            isEmpty={metrics.deliveriesChecked === 0}
            emptyMessage="Verify a delivery to see outcome split."
          />
        </div>
      </div>

      {/* Recent Activities */}
      <div className="sc-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-[#142C4E]">Recent Activities</h3>
            <p className="text-xs text-[#142C4E]/65 mt-0.5">
              Latest 8 purchasing, delivery, and discrepancy updates
            </p>
          </div>
          {metrics.unresolvedIssues > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('discrepancies')}
              className="text-xs font-semibold text-[#2675D8] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Review {metrics.unresolvedIssues} unresolved</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {recentActivities.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#142C4E]/60">
            No activities logged yet. Start by adding a supplier or creating a purchase order.
          </div>
        ) : (
          <ul className="divide-y divide-[#142C4E]/10">
            {recentActivities.map((act) => (
              <li
                key={act.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span className="shrink-0 mt-0.5 sm:mt-0">
                    {act.severity === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16A36A]" />
                    ) : act.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-[#E94B55]" />
                    ) : (
                      <FilePlus2 className="w-4 h-4 text-[#2675D8]" />
                    )}
                  </span>
                  <span className="text-sm text-[#142C4E]">{act.message}</span>
                </div>
                <span className="text-xs font-mono-num text-[#142C4E]/60 shrink-0 pl-7 sm:pl-0">
                  {act.date}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
