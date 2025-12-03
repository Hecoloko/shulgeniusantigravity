import { MoreHorizontal, Download, Mail, MessageSquare, Phone, DollarSign, ExternalLink, Printer, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface QuickAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

interface QuickActionsDropdownProps {
  actions: QuickAction[];
}

export function QuickActionsDropdown({ actions }: QuickActionsDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-background border shadow-lg z-50">
        {actions.map((action, index) => (
          <DropdownMenuItem
            key={index}
            onClick={action.onClick}
            disabled={action.disabled}
            className={action.destructive ? "text-destructive focus:text-destructive" : ""}
          >
            {action.icon && <span className="mr-2">{action.icon}</span>}
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Pre-built action creators for common actions
export const createEmailAction = (email: string, subject?: string): QuickAction => ({
  label: "Email",
  icon: <Mail className="h-4 w-4" />,
  onClick: () => window.open(`mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`, '_blank'),
  disabled: !email,
});

export const createWhatsAppAction = (phone: string, message?: string): QuickAction => ({
  label: "Share to WhatsApp",
  icon: <MessageSquare className="h-4 w-4" />,
  onClick: () => {
    const cleanPhone = phone?.replace(/\D/g, '') || '';
    window.open(`https://wa.me/${cleanPhone}${message ? `?text=${encodeURIComponent(message)}` : ''}`, '_blank');
  },
  disabled: !phone,
});

export const createTextAction = (phone: string, message?: string): QuickAction => ({
  label: "Text message",
  icon: <Phone className="h-4 w-4" />,
  onClick: () => {
    const cleanPhone = phone?.replace(/\D/g, '') || '';
    window.open(`sms:${cleanPhone}${message ? `?body=${encodeURIComponent(message)}` : ''}`, '_blank');
  },
  disabled: !phone,
});

export const createOpenInNewTabAction = (url: string): QuickAction => ({
  label: "Open in new tab",
  icon: <ExternalLink className="h-4 w-4" />,
  onClick: () => window.open(url, '_blank'),
});

export const createDownloadAction = (onClick: () => void): QuickAction => ({
  label: "Download",
  icon: <Download className="h-4 w-4" />,
  onClick,
});

export const createPrintAction = (onClick: () => void): QuickAction => ({
  label: "Print",
  icon: <Printer className="h-4 w-4" />,
  onClick,
});

export const createAddPaymentAction = (onClick: () => void): QuickAction => ({
  label: "Add a payment",
  icon: <DollarSign className="h-4 w-4" />,
  onClick,
});

export const createViewDetailsAction = (onClick: () => void): QuickAction => ({
  label: "View details",
  icon: <FileText className="h-4 w-4" />,
  onClick,
});
