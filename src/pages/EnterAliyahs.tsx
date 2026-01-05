import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, LogOut, Loader2, Users, CreditCard, BarChart3, DollarSign, Settings, ArrowLeft, Plus, User, Users2, Calendar, MoreHorizontal, Activity } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// Standard Aliyah types
const STANDARD_ALIYAHS = [
  { key: 'kohen', english: 'Kohen', hebrew: 'כהן' },
  { key: 'levi', english: 'Levi', hebrew: 'לוי' },
  { key: 'shlishi', english: 'Shlishi', hebrew: 'שלישי' },
  { key: 'revii', english: 'Revii', hebrew: 'רביעי' },
  { key: 'chamishi', english: 'Chamishi', hebrew: 'חמישי' },
  { key: 'shishi', english: 'Shishi', hebrew: 'ששי' },
  { key: 'shvii', english: 'Shvii', hebrew: 'שביעי' },
  { key: 'achron', english: 'Achron', hebrew: 'אחרון' },
];

const SPECIAL_ALIYAHS = [
  { key: 'maftir', english: 'Maftir', hebrew: 'מפטיר' },
  { key: 'psicha', english: 'Psicha', hebrew: 'פתיחה' },
  { key: 'hagba', english: 'Hagba / Galila', hebrew: 'הגבהה / גלילה' },
];

// Sample Parsha list
const PARSHIOS = [
  { value: 'bereishis', english: 'Bereishis', hebrew: 'בראשית' },
  { value: 'noach', english: 'Noach', hebrew: 'נח' },
  { value: 'lech-lecha', english: 'Lech Lecha', hebrew: 'לך לך' },
  { value: 'vayeira', english: 'Vayeira', hebrew: 'וירא' },
  { value: 'chayei-sarah', english: 'Chayei Sarah', hebrew: 'חיי שרה' },
  { value: 'toldos', english: 'Toldos', hebrew: 'תולדות' },
  { value: 'vayetzei', english: 'Vayetzei', hebrew: 'ויצא' },
  { value: 'vayishlach', english: 'Vayishlach', hebrew: 'וישלח' },
  { value: 'vayeishev', english: 'Vayeishev', hebrew: 'וישב' },
  { value: 'mikeitz', english: 'Mikeitz', hebrew: 'מקץ' },
  { value: 'vayigash', english: 'Vayigash', hebrew: 'ויגש' },
  { value: 'vayechi', english: 'Vayechi', hebrew: 'ויחי' },
  { value: 'shemos', english: 'Shemos', hebrew: 'שמות' },
  { value: 'vaeira', english: 'Vaeira', hebrew: 'וארא' },
  { value: 'bo', english: 'Bo', hebrew: 'בא' },
  { value: 'beshalach', english: 'Beshalach', hebrew: 'בשלח' },
  { value: 'yisro', english: 'Yisro', hebrew: 'יתרו' },
  { value: 'mishpatim', english: 'Mishpatim', hebrew: 'משפטים' },
  { value: 'terumah', english: 'Terumah', hebrew: 'תרומה' },
  { value: 'tetzaveh', english: 'Tetzaveh', hebrew: 'תצוה' },
];

// Hebrew years
const HEBREW_YEARS = [
  { value: '5785', hebrew: "תשפ״ה" },
  { value: '5784', hebrew: "תשפ״ד" },
  { value: '5786', hebrew: "תשפ״ו" },
];

interface AliyahRow {
  id: string;
  type: string;
  english: string;
  hebrew: string;
  personId: string | null;
  notes: string;
  price: number;
  isHosafa?: boolean;
}

const EnterAliyahs = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [selectedParsha, setSelectedParsha] = useState('vayetzei');
  const [selectedYear, setSelectedYear] = useState('5785');
  const [aliyahRows, setAliyahRows] = useState<AliyahRow[]>([]);
  const [hosafaCount, setHosafaCount] = useState(0);
  const [lineItems, setLineItems] = useState<AliyahRow[]>([]);
  const [emailInvoices, setEmailInvoices] = useState(true);
  const [textNotification, setTextNotification] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    // Initialize rows when component loads
    initializeRows();
  }, []);

  const initializeRows = () => {
    const standardRows = STANDARD_ALIYAHS.map((a, index) => ({
      id: `standard-${index}`,
      type: a.key,
      english: a.english,
      hebrew: a.hebrew,
      personId: null,
      notes: '',
      price: 0,
    }));

    const specialRows = SPECIAL_ALIYAHS.map((a, index) => ({
      id: `special-${index}`,
      type: a.key,
      english: a.english,
      hebrew: a.hebrew,
      personId: null,
      notes: '',
      price: 0,
    }));

    setAliyahRows([...standardRows, ...specialRows]);
  };

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      navigate("/auth");
      return;
    }

    setUser(session.user);
    // await fetchMembers(); // DELETED/COMMENTED OUT
    setLoading(false);
  };

  /*
  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('people')
        .select('id, first_name, last_name, email, mobile, phone')
        .order('last_name', { ascending: true });

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      console.error('Error fetching members:', error);
    }
  };
  */

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    navigate("/auth");
  };

  const updateRow = (rowId: string, field: string, value: any) => {
    setAliyahRows(prev =>
      prev.map(row => row.id === rowId ? { ...row, [field]: value } : row)
    );
  };

  const addHosafa = () => {
    const newHosafa: AliyahRow = {
      id: `hosafa-${hosafaCount}`,
      type: 'hosafa',
      english: `Hosafa ${hosafaCount + 1}`,
      hebrew: 'הוספה',
      personId: null,
      notes: '',
      price: 0,
      isHosafa: true,
    };

    // Insert hosafa after Achron (index 7) but before special aliyahs
    const achronIndex = aliyahRows.findIndex(r => r.type === 'achron');
    const newRows = [...aliyahRows];
    newRows.splice(achronIndex + 1 + hosafaCount, 0, newHosafa);
    setAliyahRows(newRows);
    setHosafaCount(prev => prev + 1);
  };

  const addLineItem = () => {
    const newItem: AliyahRow = {
      id: `line-${lineItems.length}`,
      type: 'line-item',
      english: 'Line Item',
      hebrew: '',
      personId: null,
      notes: '',
      price: 0,
    };
    setLineItems(prev => [...prev, newItem]);
  };

  const updateLineItem = (itemId: string, field: string, value: any) => {
    setLineItems(prev =>
      prev.map(item => item.id === itemId ? { ...item, [field]: value } : item)
    );
  };

  const handleSaveAndSend = async () => {
    setSaving(true);

    try {
      const parsha = PARSHIOS.find(p => p.value === selectedParsha);
      const rowsWithPerson = aliyahRows.filter(row => row.personId);

      if (rowsWithPerson.length === 0) {
        toast.error('Please select at least one person');
        setSaving(false);
        return;
      }

      // Get user's shul_id
      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) {
        toast.error('Could not find shul');
        setSaving(false);
        return;
      }

      // Group rows by person to create invoices
      const personInvoices = new Map<string, AliyahRow[]>();

      for (const row of rowsWithPerson) {
        if (row.personId) {
          const existing = personInvoices.get(row.personId) || [];
          existing.push(row);
          personInvoices.set(row.personId, existing);
        }
      }

      // Create invoices for each person
      for (const [personId, rows] of personInvoices) {
        const totalAmount = rows.reduce((sum, r) => sum + (r.price || 0), 0);

        // Generate invoice number
        const invoiceNumber = `ALY-${Date.now().toString(36).toUpperCase()}`;

        // Create invoice
        const { data: invoice, error: invoiceError } = await supabase
          .from('invoices')
          .insert({
            shul_id: userData.shul_id,
            person_id: personId,
            invoice_number: invoiceNumber,
            total_amount: totalAmount,
            balance_due: totalAmount,
            status: 'sent',
            notes: `Aliyahs for ${parsha?.english} - ${parsha?.hebrew}`,
          })
          .select()
          .single();

        if (invoiceError) throw invoiceError;

        // Create invoice items
        const invoiceItems = rows.map(row => ({
          invoice_id: invoice.id,
          description: `${row.english} - ${row.hebrew}`,
          unit_price: row.price || 0,
          quantity: 1,
          total_amount: row.price || 0,
          notes: row.notes || null,
          parsha_chodesh: `${parsha?.english} (${parsha?.hebrew})`,
        }));

        const { error: itemsError } = await supabase
          .from('invoice_items')
          .insert(invoiceItems);

        if (itemsError) throw itemsError;

        // Create kibbudim records
        const kibbudim = rows.map(row => ({
          shul_id: userData.shul_id,
          member_id: personId,
          kibbud_tag: row.type,
          parsha_chodesh: `${parsha?.english}`,
          year: parseInt(selectedYear),
          price: row.price || 0,
          mi_sheberach: row.notes || null,
          invoice_id: invoice.id,
        }));

        const { error: kibbudError } = await supabase
          .from('kibbudim')
          .insert(kibbudim);

        if (kibbudError) throw kibbudError;

        // --- NOTIFICATIONS ---

        // Fetch fresh contact info for this person (since we don't load all members anymore)
        const { data: person } = await supabase
          .from('people')
          .select('first_name, last_name, email, mobile')
          .eq('id', personId)
          .single();

        if (person) {
          // 1. Send Email if checked and user has email
          if (emailInvoices && person.email) {
            await sendNotification({
              shul_id: userData.shul_id,
              type: 'email',
              to_name: `${person.first_name} ${person.last_name}`,
              to_email: person.email,
              subject: `Invoice #${invoiceNumber} from ${shulName}`,
              message: `Attached is your invoice for ${totalAmount.toFixed(2)}. \n\nNotes: ${invoice.notes || ''}`,
              entity_type: 'invoices',
              entity_id: invoice.id,
              person_id: personId
            });
          }

          // 2. Send SMS if checked and user has mobile
          if (textNotification && person.mobile) {
            await sendNotification({
              shul_id: userData.shul_id,
              type: 'sms',
              to_name: `${person.first_name} ${person.last_name}`,
              to_phone: person.mobile,
              subject: `New Invoice from ${shulName}`,
              message: `Invoice #${invoiceNumber} for $${totalAmount.toFixed(2)} has been generated.`,
              entity_type: 'invoices',
              entity_id: invoice.id,
              person_id: personId
            });
          }
        }
      }

      toast.success(`Created ${personInvoices.size} invoice(s) for ${parsha?.english}`);

      // Reset form
      initializeRows();
      setHosafaCount(0);
      setLineItems([]);

    } catch (error: any) {
      console.error('Error saving aliyahs:', error);
      toast.error('Failed to save aliyahs');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const shulName = user?.user_metadata?.shul_name || "Your Shul";
  const selectedParshaData = PARSHIOS.find(p => p.value === selectedParsha);
  const selectedYearData = HEBREW_YEARS.find(y => y.value === selectedYear);

  // Split rows for display
  const mainAliyahs = aliyahRows.filter(r => STANDARD_ALIYAHS.some(s => s.key === r.type) || r.isHosafa);
  const specialAliyahs = aliyahRows.filter(r => SPECIAL_ALIYAHS.some(s => s.key === r.type));

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Header */}
      <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-gradient-primary flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-primary">{shulName}</h1>
                <p className="text-sm text-muted-foreground">Enter Aliyahs</p>
              </div>
            </div>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>

          {/* Navigation Menu */}
          <nav className="flex gap-2 overflow-x-auto">
            <Button variant="ghost" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button variant="ghost" onClick={() => navigate("/members")}>
              <Users className="h-4 w-4 mr-2" />
              Members
            </Button>
            <Button variant="ghost" onClick={() => navigate("/invoices")}>
              <CreditCard className="h-4 w-4 mr-2" />
              Invoices
            </Button>
            <Button variant="ghost" onClick={() => navigate("/campaigns")}>
              <DollarSign className="h-4 w-4 mr-2" />
              Campaigns
            </Button>
            <Button variant="ghost" onClick={() => navigate("/activity-log")}>
              <Activity className="h-4 w-4 mr-2" />
              Activity Log
            </Button>
            <Button variant="ghost" onClick={() => navigate("/reports")}>
              <BarChart3 className="h-4 w-4 mr-2" />
              Reports
            </Button>
            <Button variant="ghost" onClick={() => navigate("/settings")}>
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        <div className="">
          {/* Back Button and Title */}
          <div className="flex items-center gap-4 mb-6">
            <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-3xl font-bold text-primary">Enter Aliyahs</h2>
          </div>

          {/* Parsha and Year Selection */}
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 max-w-md">
              <label className="text-xs text-muted-foreground mb-1 block">Parsha/Chodesh</label>
              <Select value={selectedParsha} onValueChange={setSelectedParsha}>
                <SelectTrigger>
                  <SelectValue>
                    {selectedParshaData && `${selectedParshaData.english} - ${selectedParshaData.hebrew}`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PARSHIOS.map(parsha => (
                    <SelectItem key={parsha.value} value={parsha.value}>
                      {parsha.english} - {parsha.hebrew}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-32">
              <label className="text-xs text-muted-foreground mb-1 block">Year</label>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger>
                  <SelectValue>
                    {selectedYearData?.hebrew}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HEBREW_YEARS.map(year => (
                    <SelectItem key={year.value} value={year.value}>
                      {year.hebrew}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={initializeRows}>Reset Form</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Aliyah Rows */}
          <Card className="shadow-elegant mb-4">
            <div className="divide-y">
              {mainAliyahs.map((row) => (
                <AliyahRowComponent
                  key={row.id}
                  row={row}
                  members={members}
                  onUpdate={updateRow}
                />
              ))}
            </div>

            {/* Add Hosafa Button */}
            <div className="p-4 border-t">
              <Button variant="outline" size="sm" onClick={addHosafa}>
                <Plus className="h-4 w-4 mr-2" />
                HOSAFA
              </Button>
            </div>
          </Card>

          {/* Special Aliyahs */}
          <Card className="shadow-elegant mb-4">
            <div className="divide-y">
              {specialAliyahs.map((row) => (
                <AliyahRowComponent
                  key={row.id}
                  row={row}
                  members={members}
                  onUpdate={updateRow}
                />
              ))}
            </div>
          </Card>

          {/* Line Items */}
          {lineItems.length > 0 && (
            <Card className="shadow-elegant mb-4">
              <div className="divide-y">
                {lineItems.map((item) => (
                  <AliyahRowComponent
                    key={item.id}
                    row={item}
                    members={members}
                    onUpdate={updateLineItem}
                    isLineItem
                  />
                ))}
              </div>
            </Card>
          )}

          {/* Add Line Item Button */}
          <div className="mb-6">
            <Button variant="outline" size="sm" onClick={addLineItem}>
              <Plus className="h-4 w-4 mr-2" />
              LINE ITEM
            </Button>
          </div>

          {/* Options and Save */}
          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-2">
              <Checkbox
                id="email-invoices"
                checked={emailInvoices}
                onCheckedChange={(checked) => setEmailInvoices(!!checked)}
              />
              <label htmlFor="email-invoices" className="text-sm">
                Email invoices.
                <span className="text-muted-foreground ml-1">Notes are visible on invoice.</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="text-notification"
                checked={textNotification}
                onCheckedChange={(checked) => setTextNotification(!!checked)}
              />
              <label htmlFor="text-notification" className="text-sm">
                Text invoice notification (for members opted in to sms).
              </label>
            </div>
          </div>

          <Button
            className="bg-gradient-primary"
            onClick={handleSaveAndSend}
            disabled={saving}
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              'SAVE & SEND'
            )}
          </Button>
        </div>
      </main>
    </div>
  );
};

// Aliyah Row Component
interface AliyahRowProps {
  row: AliyahRow;
  members: any[];
  onUpdate: (rowId: string, field: string, value: any) => void;
  isLineItem?: boolean;
}

import { AsyncPersonSelect } from "@/components/ui/AsyncPersonSelect";
import { sendNotification } from "@/lib/notifications";

// ... existing code ...

function AliyahRowComponent({ row, members, onUpdate, isLineItem }: AliyahRowProps) {
  return (
    <div className="flex items-center gap-3 p-3 hover:bg-muted/50">
      {/* Aliyah Name */}
      <div className="w-36 flex-shrink-0">
        <span className="font-medium text-primary">{row.english}</span>
        {row.hebrew && <span className="text-muted-foreground ml-1">- {row.hebrew}</span>}
      </div>

      {/* Person Select */}
      <div className="w-56"> {/* Increased width slightly for combobox */}
        <AsyncPersonSelect
          value={row.personId || ''}
          onChange={(val) => onUpdate(row.id, 'personId', val)}
          placeholder="Select Person"
        />
      </div>

      {/* Notes */}
      <div className="flex-1">
        <Input
          placeholder="Invoice notes"
          value={row.notes}
          onChange={(e) => onUpdate(row.id, 'notes', e.target.value)}
          className="h-9"
        />
      </div>

      {/* Price */}
      <div className="w-24 flex items-center gap-1">
        <span className="text-muted-foreground">$</span>
        <Input
          type="number"
          placeholder="0.00"
          value={row.price || ''}
          onChange={(e) => onUpdate(row.id, 'price', parseFloat(e.target.value) || 0)}
          className="h-9"
        />
      </div>

      {/* Calendar Icon */}
      <Button variant="ghost" size="icon" className="h-9 w-9">
        <Calendar className="h-4 w-4 text-muted-foreground" />
      </Button>

      {/* Person Icon */}
      <Button variant="ghost" size="icon" className="h-9 w-9">
        <User className="h-4 w-4 text-muted-foreground" />
      </Button>

      {/* Family Icon */}
      <Button variant="ghost" size="icon" className="h-9 w-9">
        <Users2 className="h-4 w-4 text-muted-foreground" />
      </Button>

      {/* Actions */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-9 w-9">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => {
            onUpdate(row.id, 'personId', null);
            onUpdate(row.id, 'notes', '');
            onUpdate(row.id, 'price', 0);
          }}>
            Clear Row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default EnterAliyahs;
