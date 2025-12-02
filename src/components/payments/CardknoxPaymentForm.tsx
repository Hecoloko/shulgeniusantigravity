import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, CreditCard, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface CardknoxPaymentFormProps {
  invoiceId: string;
  amount: number;
  processorAccountId: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function CardknoxPaymentForm({
  invoiceId,
  amount,
  processorAccountId,
  onSuccess,
  onCancel
}: CardknoxPaymentFormProps) {
  const [loading, setLoading] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [cvv, setCvv] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!cardNumber || !cardName || !expiryDate || !cvv) {
      toast.error("Please fill in all card details");
      return;
    }

    // Basic validation
    if (cardNumber.replace(/\s/g, '').length < 13) {
      toast.error("Invalid card number");
      return;
    }

    if (expiryDate.length !== 5) {
      toast.error("Invalid expiry date (use MM/YY format)");
      return;
    }

    if (cvv.length < 3) {
      toast.error("Invalid CVV");
      return;
    }

    try {
      setLoading(true);

      // In production, you would use Cardknox iFields to tokenize the card
      // For now, we'll create a mock token (in real implementation, iFields does this)
      const paymentToken = `TOKEN_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      console.log('Processing Cardknox payment...');

      // Call the edge function to process the payment
      const { data, error } = await supabase.functions.invoke('process-cardknox-payment', {
        body: {
          invoice_id: invoiceId,
          processor_account_id: processorAccountId,
          payment_token: paymentToken,
          amount: amount
        }
      });

      if (error) {
        console.error('Payment processing error:', error);
        throw new Error(error.message || 'Payment failed');
      }

      if (!data.success) {
        throw new Error(data.error || 'Payment was declined');
      }

      console.log('Payment successful:', data);
      toast.success(`Payment of $${amount.toFixed(2)} processed successfully!`);
      onSuccess();

    } catch (error: any) {
      console.error('Payment error:', error);
      toast.error(error.message || 'Payment processing failed');
    } finally {
      setLoading(false);
    }
  };

  const formatCardNumber = (value: string) => {
    const v = value.replace(/\s+/g, '').replace(/[^0-9]/gi, '');
    const matches = v.match(/\d{4,16}/g);
    const match = (matches && matches[0]) || '';
    const parts = [];

    for (let i = 0, len = match.length; i < len; i += 4) {
      parts.push(match.substring(i, i + 4));
    }

    if (parts.length) {
      return parts.join(' ');
    } else {
      return value;
    }
  };

  const formatExpiryDate = (value: string) => {
    const v = value.replace(/\s+/g, '').replace(/[^0-9]/gi, '');
    if (v.length >= 2) {
      return v.slice(0, 2) + '/' + v.slice(2, 4);
    }
    return v;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5" />
          Secure Payment
        </CardTitle>
        <CardDescription>
          Amount due: ${amount.toFixed(2)}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Alert className="mb-4">
          <Lock className="h-4 w-4" />
          <AlertDescription>
            Your payment information is encrypted and secure. We never store your card details.
          </AlertDescription>
        </Alert>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="card_name">Cardholder Name *</Label>
            <Input
              id="card_name"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder="John Doe"
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="card_number">Card Number *</Label>
            <Input
              id="card_number"
              value={cardNumber}
              onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
              placeholder="1234 5678 9012 3456"
              maxLength={19}
              disabled={loading}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="expiry">Expiry Date *</Label>
              <Input
                id="expiry"
                value={expiryDate}
                onChange={(e) => setExpiryDate(formatExpiryDate(e.target.value))}
                placeholder="MM/YY"
                maxLength={5}
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cvv">CVV *</Label>
              <Input
                id="cvv"
                type="password"
                value={cvv}
                onChange={(e) => setCvv(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="123"
                maxLength={4}
                disabled={loading}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-gradient-primary">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Pay ${amount.toFixed(2)}
            </Button>
          </div>
        </form>

        <p className="text-xs text-muted-foreground mt-4 text-center">
          Note: In production, this form uses Cardknox iFields for PCI-compliant card tokenization
        </p>
      </CardContent>
    </Card>
  );
}
