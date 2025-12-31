import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Building2, Users, CreditCard, Activity } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export default function PlatformDashboard() {
    const { data: stats, isLoading } = useQuery({
        queryKey: ['platform-stats'],
        queryFn: async () => {
            // Fetch total shuls
            const { count: shulCount, error: shulError } = await supabase
                .from('shuls')
                .select('*', { count: 'exact', head: true });

            if (shulError) throw shulError;

            // Fetch active users (rough estimate using user_roles)
            const { count: userCount, error: userError } = await supabase
                .from('users')
                .select('*', { count: 'exact', head: true });

            if (userError) throw userError;

            return {
                totalShuls: shulCount || 0,
                totalUsers: userCount || 0,
                mrr: 0, // Placeholder
                growth: "+12%" // Placeholder
            };
        }
    });

    const StatCard = ({ title, value, icon: Icon, description }: any) => (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                    {title}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                <p className="text-xs text-muted-foreground">
                    {description}
                </p>
            </CardContent>
        </Card>
    );

    return (
        <div className="space-y-8">
            <div>
                <h2 className="text-3xl font-bold tracking-tight">Platform Overview</h2>
                <p className="text-muted-foreground">
                    Welcome back, Platform Admin. Here's what's happening across all Shuls.
                </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    title="Total Shuls"
                    value={isLoading ? "..." : stats?.totalShuls}
                    icon={Building2}
                    description="Active organizations"
                />
                <StatCard
                    title="Total Users"
                    value={isLoading ? "..." : stats?.totalUsers}
                    icon={Users}
                    description="Registered admins & members"
                />
                <StatCard
                    title="Monthly Recurring Revenue"
                    value="$0.00"
                    icon={CreditCard}
                    description="Pending Stripe Integration"
                />
                <StatCard
                    title="System Health"
                    value="Healthy"
                    icon={Activity}
                    description="All systems operational"
                />
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
                <Card className="col-span-4">
                    <CardHeader>
                        <CardTitle>Recent Signups</CardTitle>
                        <CardDescription>
                            New Shuls joined in the last 30 days.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-center h-[200px] text-muted-foreground border-2 border-dashed rounded-lg">
                            Chart Placeholder
                        </div>
                    </CardContent>
                </Card>

                <Card className="col-span-3">
                    <CardHeader>
                        <CardTitle>Recent Activity</CardTitle>
                        <CardDescription>
                            Latest system events
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {/* Placeholder items */}
                            <div className="flex items-center">
                                <div className="ml-4 space-y-1">
                                    <p className="text-sm font-medium leading-none">New Shul Created</p>
                                    <p className="text-sm text-muted-foreground">
                                        Anshei Shalom joined recently
                                    </p>
                                </div>
                                <div className="ml-auto font-medium text-xs text-muted-foreground">2m ago</div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
