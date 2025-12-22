import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import MemberDetail from "./pages/MemberDetail";
import Reports from "./pages/Reports";
import Invoices from "./pages/Invoices";
import Campaigns from "./pages/Campaigns";
import Settings from "./pages/Settings";
import PaymentSuccess from "./pages/PaymentSuccess";
import Forms from "./pages/Forms";
import FormBuilder from "./pages/FormBuilder";
import Seating from "./pages/Seating";
import SeatingBuilder from "./pages/SeatingBuilder";
import ActivityLog from "./pages/ActivityLog";
import EnterAliyahs from "./pages/EnterAliyahs";
import TestPayment from "./pages/TestPayment";
import NotFound from "./pages/NotFound";

// Public shul pages
import ShulPublicLayout from "./pages/public/ShulPublicLayout";
import ShulPublicHome from "./pages/public/ShulPublicHome";
import ShulSchedulePage from "./pages/public/ShulSchedulePage";
import ShulDonatePage from "./pages/public/ShulDonatePage";
import ShulFormsPage from "./pages/public/ShulFormsPage";
import ShulFormView from "./pages/public/ShulFormView";
import ShulAuthPage from "./pages/public/ShulAuthPage";
import ShulAuthRedirect from "./pages/public/ShulAuthRedirect";
import ShulPayInvoicePage from "./pages/public/ShulPayInvoicePage";
import ShulMemberPortal from "./pages/public/ShulMemberPortal";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/members" element={<Members />} />
          <Route path="/members/:id" element={<MemberDetail />} />
          <Route path="/invoices" element={<Invoices />} />
          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/forms" element={<Forms />} />
          <Route path="/forms/:id" element={<FormBuilder />} />
          <Route path="/seating" element={<Seating />} />
          <Route path="/seating/:id" element={<SeatingBuilder />} />
          <Route path="/activity-log" element={<ActivityLog />} />
          <Route path="/enter-aliyahs" element={<EnterAliyahs />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />
          <Route path="/test-payment" element={<TestPayment />} />
          
          {/* Public Shul Pages - accessible via /s/shul-slug */}
          <Route path="/s/:slug" element={<ShulPublicLayout />}>
            <Route index element={<ShulPublicHome />} />
            <Route path="schedule" element={<ShulSchedulePage />} />
            <Route path="donate" element={<ShulDonatePage />} />
            <Route path="forms" element={<ShulFormsPage />} />
            <Route path="forms/:formId" element={<ShulFormView />} />
            <Route path="login" element={<ShulAuthPage />} />
            <Route path="auth" element={<ShulAuthRedirect />} />
            <Route path="portal" element={<ShulMemberPortal />} />
            <Route path="pay/:invoiceId" element={<ShulPayInvoicePage />} />
          </Route>
          
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
