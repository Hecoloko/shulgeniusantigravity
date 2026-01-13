import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Debug() {
    const [shuls, setShuls] = useState<any[]>([]);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        runDebug();
    }, []);

    const runDebug = async () => {
        setLoading(true);
        // 1. Fetch all shuls user can see
        const { data: shulList, error: shulError } = await supabase
            .from('shuls')
            .select('id, name');

        if (shulList) {
            setShuls(shulList);
            const newCounts: Record<string, number> = {};

            // 2. Count people for each shul
            for (const shul of shulList) {
                const { count } = await supabase
                    .from('people')
                    .select('id', { count: 'exact', head: true })
                    .eq('shul_id', shul.id);

                newCounts[shul.id] = count || 0;
            }

            // 3. Count orphans (shul_id is null)
            const { count: orphanCount } = await supabase
                .from('people')
                .select('id', { count: 'exact', head: true })
                .is('shul_id', null);

            newCounts['orphans'] = orphanCount || 0;

            setCounts(newCounts);
        }
        setLoading(false);
    };

    return (
        <div className="p-8">
            <h1 className="text-2xl font-bold mb-4">Debug: Shul Data Distribution</h1>
            {loading ? (
                <p>Loading...</p>
            ) : (
                <div className="grid gap-4">
                    <Card className="bg-red-50 border-red-200">
                        <CardHeader>
                            <CardTitle className="text-red-800">Orphaned Members (No Shul)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-xl font-bold text-red-800">{counts['orphans'] || 0}</div>
                        </CardContent>
                    </Card>

                    {shuls.map(shul => (
                        <Card key={shul.id}>
                            <CardHeader>
                                <CardTitle>{shul.name}</CardTitle>
                                <div className="text-xs text-muted-foreground">{shul.id}</div>
                            </CardHeader>
                            <CardContent>
                                <div className="text-xl font-bold">Members: {counts[shul.id]}</div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
