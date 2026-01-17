import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShulContext } from "@/contexts/ShulContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Building2, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Membership {
    shul_id: string;
    role: string;
    shuls: {
        name: string;
    };
}

export default function SelectShul() {
    const navigate = useNavigate();
    const { selectShul } = useShulContext();
    const [memberships, setMemberships] = useState<Membership[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchMemberships() {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return navigate("/login");

            const { data, error } = await supabase
                .from("user_roles")
                .select(`
                    shul_id,
                    role,
                    shuls ( name, slug )
                `)
                .eq("user_id", user.id);

            if (error) {
                console.error("Error fetching memberships", error);
            } else {
                let foundMemberships = data || [];

                // Fallback: Check legacy
                if (foundMemberships.length === 0) {
                    const { data: legacyUser } = await supabase
                        .from('users')
                        .select('shul_id, shuls:shul_id(name, slug)')
                        .eq('id', user.id)
                        .maybeSingle();

                    if (legacyUser?.shul_id && legacyUser?.shuls) {
                        foundMemberships = [{
                            shul_id: legacyUser.shul_id,
                            role: 'shul_admin', // Assumed
                            shuls: legacyUser.shuls as any
                        }];
                    }
                }
                setMemberships(foundMemberships);
            }
            setLoading(false);
        }

        fetchMemberships();
    }, [navigate]);

    const handleSelect = (shulId: string) => {
        selectShul(shulId);

        const selectedMembership = memberships.find(m => m.shul_id === shulId);
        if (selectedMembership) {
            const role = selectedMembership.role;
            const slug = (selectedMembership.shuls as any).slug;

            if (role === 'shul_admin' || role === 'super_admin') {
                navigate("/dashboard");
            } else {
                navigate(`/s/${slug}/portal`);
            }
        } else {
            // Fallback
            navigate("/");
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        navigate("/login");
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="animate-pulse flex flex-col items-center">
                    <div className="h-12 w-12 bg-slate-200 rounded-full mb-4"></div>
                    <div className="h-4 w-32 bg-slate-200 rounded"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
            <Card className="w-full max-w-md shadow-xl border-slate-200">
                <CardHeader className="text-center pb-8 border-b border-slate-100 bg-white rounded-t-xl">
                    <div className="mx-auto bg-blue-100 p-3 rounded-full w-16 h-16 flex items-center justify-center mb-4">
                        <Building2 className="w-8 h-8 text-blue-600" />
                    </div>
                    <CardTitle className="text-2xl font-bold text-slate-800">Select Organization</CardTitle>
                    <CardDescription className="text-slate-500">
                        You are a member of multiple organizations. Choose one to continue.
                    </CardDescription>
                </CardHeader>
                <CardContent className="pt-6 bg-slate-50/50">
                    <div className="space-y-3">
                        {memberships.map((m) => (
                            <button
                                key={m.shul_id}
                                onClick={() => handleSelect(m.shul_id)}
                                className="w-full bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 p-4 rounded-xl flex items-center justify-between transition-all group"
                            >
                                <div className="flex flex-col items-start">
                                    <span className="font-semibold text-slate-800">{m.shuls?.name || "Unnamed Shul"}</span>
                                    <span className="text-xs text-slate-400 capitalize bg-slate-100 px-2 py-0.5 rounded-full mt-1 group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                                        {m.role}
                                    </span>
                                </div>
                                <div className="h-8 w-8 rounded-full border border-slate-100 flex items-center justify-center bg-slate-50 group-hover:bg-blue-500 group-hover:border-blue-500 transition-colors">
                                    <svg className="w-4 h-4 text-slate-300 group-hover:text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                    </svg>
                                </div>
                            </button>
                        ))}

                        {memberships.length === 0 && (
                            <div className="text-center py-8 text-slate-500">
                                <p>You aren't a member of any organizations yet.</p>
                            </div>
                        )}

                        <div className="pt-4 flex flex-col gap-3">


                            <Button variant="ghost" className="w-full text-slate-400 hover:text-red-500" onClick={handleLogout}>
                                <LogOut className="w-4 h-4 mr-2" />
                                Log Out
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
