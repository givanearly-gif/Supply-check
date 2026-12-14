import React from 'react';
import {
  DeliveryResult,
  DiscrepancyStatus,
  DiscrepancyType,
  LineStatusBadge,
  PurchaseOrderStatus,
} from '../types/supplycheck';

type BadgeVariant =
  | DiscrepancyStatus
  | DiscrepancyType
  | PurchaseOrderStatus
  | DeliveryResult
  | LineStatusBadge;

interface StatusBadgeProps {
  status: BadgeVariant;
}

const STYLE_MAP: Record<string, { bg: string; text: string; border: string }> = {
  Pending: { bg: '#FFFFFF', text: '#E94B55', border: '#E94B55' },
  'Contacted Supplier': { bg: '#2675D8', text: '#FFFFFF', border: '#2675D8' },
  Resolved: { bg: '#16A36A', text: '#FFFFFF', border: '#16A36A' },
  Refunded: { bg: '#FFFFFF', text: '#16A36A', border: '#16A36A' },
  Verified: { bg: '#16A36A', text: '#FFFFFF', border: '#16A36A' },
  OK: { bg: '#16A36A', text: '#FFFFFF', border: '#16A36A' },
  Completed: { bg: '#16A36A', text: '#FFFFFF', border: '#16A36A' },
  Open: { bg: '#FFFFFF', text: '#2675D8', border: '#2675D8' },
  'Partially Received': { bg: '#2675D8', text: '#FFFFFF', border: '#2675D8' },
  Outstanding: { bg: '#2675D8', text: '#FFFFFF', border: '#2675D8' },
  'Discrepancy Found': { bg: '#E94B55', text: '#FFFFFF', border: '#E94B55' },
  Missing: { bg: '#E94B55', text: '#FFFFFF', border: '#E94B55' },
  Damaged: { bg: '#E94B55', text: '#FFFFFF', border: '#E94B55' },
  Price: { bg: '#E94B55', text: '#FFFFFF', border: '#E94B55' },
  'Price Difference': { bg: '#E94B55', text: '#FFFFFF', border: '#E94B55' },
  'Over-delivery': { bg: '#142C4E', text: '#FFFFFF', border: '#142C4E' },
  'Over-delivered': { bg: '#142C4E', text: '#FFFFFF', border: '#142C4E' },
  Unordered: { bg: '#142C4E', text: '#FFFFFF', border: '#142C4E' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const style = STYLE_MAP[status] || { bg: '#EAF1F9', text: '#142C4E', border: '#142C4E' };
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0"
      style={{
        backgroundColor: style.bg,
        color: style.text,
        border: `1px solid ${style.border}`,
      }}
    >
      {status}
    </span>
  );
};
