import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SummaryCardProps {
  value: string | number;
  label: string;
  variant?: 'primary' | 'success' | 'warning' | 'destructive';
  className?: string;
}

const variantStyles = {
  primary: 'border-l-primary',
  success: 'border-l-green-500',
  warning: 'border-l-orange-500',
  destructive: 'border-l-destructive',
};

const valueStyles = {
  primary: 'text-foreground',
  success: 'text-foreground',
  warning: 'text-foreground',
  destructive: 'text-destructive',
};

export function SummaryCard({ value, label, variant = 'primary', className }: SummaryCardProps) {
  return (
    <Card className={cn("shadow-elegant border-l-4", variantStyles[variant], className)}>
      <CardContent className="pt-6">
        <div className={cn("text-3xl font-bold", valueStyles[variant])}>
          {typeof value === 'number' 
            ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            : value
          }
        </div>
        <div className="text-sm text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  );
}
