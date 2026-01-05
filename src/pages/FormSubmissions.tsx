import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, ArrowLeft, Download } from "lucide-react";
import { exportToCSV } from "@/lib/export-utils";
import { toast } from "sonner";
import { format } from "date-fns";

export default function FormSubmissions() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [form, setForm] = useState<any>(null);
    const [fields, setFields] = useState<any[]>([]);
    const [submissions, setSubmissions] = useState<any[]>([]);

    useEffect(() => {
        fetchData();
    }, [id]);

    const fetchData = async () => {
        try {
            // 1. Fetch Form Details
            const { data: formData, error: formError } = await supabase
                .from('forms')
                .select('name')
                .eq('id', id)
                .single();

            if (formError) throw formError;
            setForm(formData);

            // 2. Fetch Form Fields (to know columns)
            const { data: fieldsData, error: fieldsError } = await supabase
                .from('form_fields')
                .select('*')
                .eq('form_id', id)
                .order('display_order');

            if (fieldsError) throw fieldsError;
            setFields(fieldsData || []);

            // 3. Fetch Submissions
            const { data: subsData, error: subsError } = await supabase
                .from('form_submissions' as any)
                .select('*, people(first_name, last_name, email)')
                .eq('form_id', id)
                .order('created_at', { ascending: false });

            if (subsError) throw subsError;
            setSubmissions(subsData || []);

        } catch (error) {
            console.error('Error fetching submissions:', error);
            toast.error('Failed to load submissions');
        } finally {
            setLoading(false);
        }
    };

    const handleExport = () => {
        // Flatten data for export
        const exportData = submissions.map(sub => {
            const flat: any = {
                SubmissionDate: format(new Date(sub.created_at), 'yyyy-MM-dd HH:mm'),
                SubmittedBy: sub.people ? `${sub.people.first_name} ${sub.people.last_name}` : 'Guest',
            };

            // Add dynamic fields
            fields.forEach(field => {
                const val = sub.submission_data[field.id];
                // Handle objects (address etc)
                if (typeof val === 'object' && val !== null) {
                    flat[field.field_label] = JSON.stringify(val);
                } else {
                    flat[field.field_label] = val;
                }
            });

            return flat;
        });

        // Create dynamic headers
        const headers = [
            { key: 'SubmissionDate', label: 'Date' },
            { key: 'SubmittedBy', label: 'Submitted By' },
            ...fields.map(f => ({ key: f.field_label, label: f.field_label }))
        ];

        exportToCSV(exportData, `submissions-${form?.name}`, headers);
        toast.success('Export started');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="container mx-auto p-6 space-y-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="sm" onClick={() => navigate('/forms')}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Forms
                </Button>
                <div>
                    <h1 className="text-3xl font-bold">{form?.name} Submissions</h1>
                    <p className="text-muted-foreground">{submissions.length} total responses</p>
                </div>
                <div className="ml-auto">
                    <Button variant="outline" onClick={handleExport} disabled={submissions.length === 0}>
                        <Download className="h-4 w-4 mr-2" />
                        Export CSV
                    </Button>
                </div>
            </div>

            <Card>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[180px]">Date</TableHead>
                                    <TableHead className="w-[200px]">Submitted By</TableHead>
                                    {fields.map(field => (
                                        <TableHead key={field.id} className="min-w-[150px]">{field.field_label}</TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {submissions.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={2 + fields.length} className="text-center py-8 text-muted-foreground">
                                            No submissions yet.
                                        </TableCell>
                                    </TableRow>
                                )}
                                {submissions.map(sub => (
                                    <TableRow key={sub.id}>
                                        <TableCell className="text-muted-foreground">
                                            {format(new Date(sub.created_at), 'MMM d, yyyy HH:mm')}
                                        </TableCell>
                                        <TableCell>
                                            {sub.people ? (
                                                <div className="flex flex-col">
                                                    <span className="font-medium">{sub.people.first_name} {sub.people.last_name}</span>
                                                    <span className="text-xs text-muted-foreground">{sub.people.email}</span>
                                                </div>
                                            ) : (
                                                <span className="text-muted-foreground italic">Guest</span>
                                            )}
                                        </TableCell>
                                        {fields.map(field => {
                                            const val = sub.submission_data[field.id];
                                            return (
                                                <TableCell key={field.id}>
                                                    {renderCellValue(val, field.field_type)}
                                                </TableCell>
                                            )
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

function renderCellValue(value: any, type: string) {
    if (value === null || value === undefined) return '-';

    if (type === 'checkbox') {
        return value ? 'Yes' : 'No';
    }

    if (type === 'address' && typeof value === 'object') {
        return `${value.street || ''}, ${value.city || ''}`;
    }

    if (typeof value === 'object') {
        return JSON.stringify(value);
    }

    return String(value);
}
