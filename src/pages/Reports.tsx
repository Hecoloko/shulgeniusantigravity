import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogOut, Loader2, DollarSign, Users, CreditCard, Clock, Receipt } from "lucide-react";
import { toast } from "sonner";
import { MemberReport } from "@/components/reports/MemberReport";
import { FinancialReport } from "@/components/reports/FinancialReport";
import { ARReport } from "@/components/reports/ARReport";
import { SubscriptionReport } from "@/components/reports/SubscriptionReport";
import { IncomeReport } from "@/components/reports/IncomeReport";
import { useShulContext } from "@/contexts/ShulContext";

const Reports = () => {
  const navigate = useNavigate();
  const { activeShulId } = useShulContext();

  return (
    <div className="">
      {/* Header */}


      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Reports & Analytics</h2>
          <p className="text-muted-foreground">View insights and export data for your congregation</p>
        </div>

        <Tabs defaultValue="members" className="space-y-6">
          <TabsList className="flex flex-wrap gap-1 h-auto p-1">
            <TabsTrigger value="members" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Members
            </TabsTrigger>
            <TabsTrigger value="financial" className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Financial
            </TabsTrigger>
            <TabsTrigger value="ar" className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              A/R Aging
            </TabsTrigger>
            <TabsTrigger value="subscriptions" className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Subscriptions
            </TabsTrigger>
            <TabsTrigger value="income" className="flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Income
            </TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="space-y-6">
            <MemberReport />
          </TabsContent>

          <TabsContent value="financial" className="space-y-6">
            <FinancialReport />
          </TabsContent>

          <TabsContent value="ar" className="space-y-6">
            <ARReport />
          </TabsContent>

          <TabsContent value="subscriptions" className="space-y-6">
            <SubscriptionReport />
          </TabsContent>

          <TabsContent value="income" className="space-y-6">
            <IncomeReport />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Reports;
