import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import SelectShul from "./pages/auth/SelectShul";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import MemberDetail from "./pages/MemberDetail";
import Reports from "./pages/Reports";
import Invoices from "./pages/Invoices";
import Campaigns from "./pages/Campaigns";
import Settings from "./pages/Settings";
import Billing from "./pages/admin/Billing";
import PaymentSuccess from "./pages/PaymentSuccess";
import Forms from "./pages/Forms";
import FormBuilder from "./pages/FormBuilder";
import FormSubmissions from "./pages/FormSubmissions";
import Events from "./pages/Events";
import EventEditor from "./pages/events/EventEditor";
import Seating from "./pages/Seating";
import SeatingBuilder from "./pages/SeatingBuilder";
import ActivityLog from "./pages/ActivityLog";
import Statements from "./pages/Statements";
import AccountsPayable from "./pages/AccountsPayable";
import Communications from "./pages/Communications";
import EnterAliyahs from "./pages/EnterAliyahs";
import TestPayment from "./pages/TestPayment";
import TestPayment from "./pages/TestPayment";
import NotFound from "./pages/NotFound";
import Debug from "./pages/Debug";

// Public shul pages
import ShulPublicLayout from "./pages/public/ShulPublicLayout";
import ShulPublicHome from "./pages/public/ShulPublicHome";
import ShulSchedulePage from "./pages/public/ShulSchedulePage";
import ShulDonatePage from "./pages/public/ShulDonatePage";
import ShulFormsPage from "./pages/public/ShulFormsPage";
import ShulFormView from "./pages/public/ShulFormView";
import ShulAuthPage from "./pages/public/ShulAuthPage";
import ShulCampaignPage from "./pages/public/ShulCampaignPage";
import ShulEventsPage from "./pages/public/ShulEventsPage";
import ShulEventRegister from "./pages/public/ShulEventRegister";

import ShulPayInvoicePage from "./pages/public/ShulPayInvoicePage";
import ShulMemberPortal from "./pages/public/ShulMemberPortal";

// Platform Admin Pages
import PlatformLayout from "./pages/platform/PlatformLayout";
import PlatformDashboard from "./pages/platform/Dashboard";
import ShulManagement from "./pages/platform/ShulManagement";
import PlatformUsers from "./pages/platform/PlatformUsers";
import PlatformAdmins from "./pages/platform/PlatformAdmins";

// Context providers
import { ShulProvider } from "./contexts/ShulContext";
import AdminLayout from "./components/AdminLayout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

// Removed duplicate AdminLayout definition which was conflicting with the import

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/select-shul" element={
            <ShulProvider>
              <SelectShul />
            </ShulProvider>
          } />

          {/* Admin routes wrapped in ShulProvider */}
          {/* Admin routes - using Layout to persist Sidebar */}
          <Route element={<AdminLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/members" element={<Members />} />
            <Route path="/members/:id" element={<MemberDetail />} />
            <Route path="/invoices" element={<Invoices />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/billing" element={<Billing />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/forms" element={<Forms />} />
            <Route path="/forms/:id" element={<FormBuilder />} />
            <Route path="/forms/:id/submissions" element={<FormSubmissions />} />
            <Route path="/events" element={<Events />} />
            <Route path="/events/:id" element={<EventEditor />} />
            <Route path="/seating" element={<Seating />} />
            <Route path="/seating/:id" element={<SeatingBuilder />} />
            <Route path="/activity-log" element={<ActivityLog />} />
            <Route path="/statements" element={<Statements />} />
            <Route path="/accounts-payable" element={<AccountsPayable />} />
            <Route path="/communications" element={<Communications />} />
            <Route path="/enter-aliyahs" element={<EnterAliyahs />} />

            {/* Platform Admin Routes */}
            <Route path="/platform/shuls" element={<ShulManagement />} />
            <Route path="/platform/users" element={<PlatformUsers />} />
            <Route path="/platform/admins" element={<PlatformAdmins />} />
            <Route path="/platform/settings" element={<div>Platform Settings (Coming Soon)</div>} />
            <Route path="/debug" element={<Debug />} />
          </Route>

          {/* Public Shul Pages - accessible via /s/shul-slug */}
          <Route path="/s/:slug" element={<ShulPublicLayout />}>
            <Route index element={<ShulPublicHome />} />
            <Route path="schedule" element={<ShulSchedulePage />} />
            <Route path="donate" element={<ShulDonatePage />} />
            <Route path="campaign/:campaignId" element={<ShulCampaignPage />} />
            <Route path="events" element={<ShulEventsPage />} />
            <Route path="events/:eventId" element={<ShulEventRegister />} />
            <Route path="forms" element={<ShulFormsPage />} />
            <Route path="forms/:formId" element={<ShulFormView />} />
            <Route path="login" element={<ShulAuthPage />} />

            <Route path="portal" element={<ShulMemberPortal />} />
            <Route path="pay/:token" element={<ShulPayInvoicePage />} />
          </Route>

          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
