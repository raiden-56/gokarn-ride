import { BOOKING_STATUS, DELIVERY_STATUS, DEPOSIT_STATUS, PAYMENT_STATUS, UNIT_STATUS, VERIFICATION_STATUS } from "@/lib/status";
import type { BookingStatus, DeliveryStatus, DepositStatus, PaymentStatus, UnitStatus, VerificationStatus } from "@/types/db";
import { StatusBadge } from "./status-badge";

export const BookingStatusBadge = ({ status, customer = false }: { status: BookingStatus; customer?: boolean }) => (
  <StatusBadge tone={BOOKING_STATUS[status].tone}>{customer ? BOOKING_STATUS[status].customer : BOOKING_STATUS[status].label}</StatusBadge>
);
export const PaymentStatusBadge = ({ status }: { status: PaymentStatus }) => (
  <StatusBadge tone={PAYMENT_STATUS[status].tone}>{PAYMENT_STATUS[status].label}</StatusBadge>
);
export const DeliveryStatusBadge = ({ status }: { status: DeliveryStatus }) => (
  <StatusBadge tone={DELIVERY_STATUS[status].tone}>{DELIVERY_STATUS[status].label}</StatusBadge>
);
export const DepositStatusBadge = ({ status }: { status: DepositStatus }) => (
  <StatusBadge tone={DEPOSIT_STATUS[status].tone}>{DEPOSIT_STATUS[status].label}</StatusBadge>
);
export const UnitStatusBadge = ({ status }: { status: UnitStatus }) => (
  <StatusBadge tone={UNIT_STATUS[status].tone}>{UNIT_STATUS[status].label}</StatusBadge>
);
export const VerificationBadge = ({ status }: { status: VerificationStatus }) => (
  <StatusBadge tone={VERIFICATION_STATUS[status].tone}>{VERIFICATION_STATUS[status].label}</StatusBadge>
);
