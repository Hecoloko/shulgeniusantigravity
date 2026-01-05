import { PaymentMethodsList } from "@/components/payments/PaymentMethodsList";

interface MemberPaymentMethodsTabProps {
  memberId: string;
  shulId: string;
}

export function MemberPaymentMethodsTab({ memberId, shulId }: MemberPaymentMethodsTabProps) {
  return (
    <div className="py-4">
      <PaymentMethodsList
        shulId={shulId}
        personId={memberId}
      />
    </div>
  );
}
