import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Clock, Loader2 } from "lucide-react";

interface MinyanSchedule {
  id: string;
  day_type: string;
  service_type: string;
  time: string;
  is_zman: boolean;
  is_active: boolean;
  notes: string | null;
  sort_order: number | null;
}

const DAY_OPTIONS = [
  { value: 'sunday', label: 'Sunday' },
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'shabbos', label: 'Shabbos' },
  { value: 'rosh_chodesh', label: 'Rosh Chodesh' },
  { value: 'fast_day', label: 'Fast Day' },
  { value: 'legal_holiday', label: 'Legal Holiday' },
  { value: 'selichos', label: 'Selichos' },
  { value: 'chol_hamoed', label: 'Chol Hamoed' },
  { value: 'yom_tov', label: 'Yom Tov' },
];

const SERVICE_OPTIONS = [
  { value: 'shacharis', label: 'Shacharis' },
  { value: 'mincha', label: 'Mincha' },
  { value: 'maariv', label: 'Maariv' },
  { value: 'shiur', label: 'Shiur / Event' },
];

const DAY_LABELS: Record<string, string> = {
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  shabbos: 'Shabbos',
  yom_tov: 'Yom Tov',
  rosh_chodesh: 'Rosh Chodesh',
  fast_day: 'Fast Day',
  legal_holiday: 'Legal Holiday',
  selichos: 'Selichos',
  chol_hamoed: 'Chol Hamoed',
};

const SERVICE_LABELS: Record<string, string> = {
  shacharis: 'Shacharis',
  mincha: 'Mincha',
  maariv: 'Maariv',
  shiur: 'Shiur / Event',
};

export function MinyanScheduleSettings() {
  const [schedules, setSchedules] = useState<MinyanSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shulId, setShulId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<MinyanSchedule | null>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    day_type: 'sunday',
    service_type: 'shacharis',
    time: '',
    is_zman: false,
    is_active: true,
    notes: '',
    sort_order: 0,
  });

  useEffect(() => {
    fetchUserShul();
  }, []);

  const fetchUserShul = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: userData } = await supabase
      .from('users')
      .select('shul_id')
      .eq('id', user.id)
      .single();

    if (userData?.shul_id) {
      setShulId(userData.shul_id);
      fetchSchedules(userData.shul_id);
    }
  };

  const fetchSchedules = async (shulId: string) => {
    const { data, error } = await supabase
      .from('minyan_schedules')
      .select('*')
      .eq('shul_id', shulId)
      .order('sort_order')
      .order('day_type')
      .order('service_type');

    if (error) {
      console.error('Error fetching schedules:', error);
      toast.error('Failed to load schedules');
    } else {
      setSchedules(data || []);
    }
    setLoading(false);
  };

  const handleOpenDialog = (schedule?: MinyanSchedule) => {
    if (schedule) {
      setEditingSchedule(schedule);
      setFormData({
        day_type: schedule.day_type,
        service_type: schedule.service_type,
        time: schedule.time,
        is_zman: schedule.is_zman,
        is_active: schedule.is_active,
        notes: schedule.notes || '',
        sort_order: schedule.sort_order || 0,
      });
    } else {
      setEditingSchedule(null);
      setFormData({
        day_type: 'sunday',
        service_type: 'shacharis',
        time: '',
        is_zman: false,
        is_active: true,
        notes: '',
        sort_order: schedules.length,
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!shulId || !formData.time) {
      toast.error('Please enter a time');
      return;
    }

    setSaving(true);

    if (editingSchedule) {
      // Update existing
      const { error } = await supabase
        .from('minyan_schedules')
        .update({
          day_type: formData.day_type,
          service_type: formData.service_type,
          time: formData.time,
          is_zman: formData.is_zman,
          is_active: formData.is_active,
          notes: formData.notes || null,
          sort_order: formData.sort_order,
        })
        .eq('id', editingSchedule.id);

      if (error) {
        toast.error('Failed to update schedule');
        console.error(error);
      } else {
        toast.success('Schedule updated');
        fetchSchedules(shulId);
      }
    } else {
      // Create new
      const { error } = await supabase
        .from('minyan_schedules')
        .insert({
          shul_id: shulId,
          day_type: formData.day_type,
          service_type: formData.service_type,
          time: formData.time,
          is_zman: formData.is_zman,
          is_active: formData.is_active,
          notes: formData.notes || null,
          sort_order: formData.sort_order,
        });

      if (error) {
        toast.error('Failed to create schedule');
        console.error(error);
      } else {
        toast.success('Schedule created');
        fetchSchedules(shulId);
      }
    }

    setSaving(false);
    setDialogOpen(false);
  };

  const handleDelete = async (id: string) => {
    if (!shulId) return;
    
    const confirmed = window.confirm('Are you sure you want to delete this schedule?');
    if (!confirmed) return;

    const { error } = await supabase
      .from('minyan_schedules')
      .delete()
      .eq('id', id);

    if (error) {
      toast.error('Failed to delete schedule');
      console.error(error);
    } else {
      toast.success('Schedule deleted');
      fetchSchedules(shulId);
    }
  };

  const handleToggleActive = async (id: string, currentValue: boolean) => {
    if (!shulId) return;

    const { error } = await supabase
      .from('minyan_schedules')
      .update({ is_active: !currentValue })
      .eq('id', id);

    if (error) {
      toast.error('Failed to update schedule');
    } else {
      fetchSchedules(shulId);
    }
  };

  if (loading) {
    return (
      <Card className="shadow-elegant">
        <CardContent className="py-8 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Minyan Schedule
            </CardTitle>
            <CardDescription>Manage your shul's davening times displayed on the public website</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => handleOpenDialog()}>
                <Plus className="h-4 w-4 mr-2" />
                Add Time
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingSchedule ? 'Edit Schedule' : 'Add New Schedule'}</DialogTitle>
                <DialogDescription>
                  {editingSchedule ? 'Update the minyan time details' : 'Add a new minyan time to your schedule'}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Day</Label>
                    <Select
                      value={formData.day_type}
                      onValueChange={(value) => setFormData({ ...formData, day_type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAY_OPTIONS.map(opt => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Service</Label>
                    <Select
                      value={formData.service_type}
                      onValueChange={(value) => setFormData({ ...formData, service_type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SERVICE_OPTIONS.map(opt => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Time</Label>
                  <Input
                    placeholder="e.g., 7:00, 7:30 AM, Sunset"
                    value={formData.time}
                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Zman-Based Time</Label>
                    <p className="text-xs text-muted-foreground">Highlight this time in orange (changes based on zmanim)</p>
                  </div>
                  <Switch
                    checked={formData.is_zman}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_zman: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Active</Label>
                    <p className="text-xs text-muted-foreground">Show this time on the public schedule</p>
                  </div>
                  <Switch
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Notes (optional)</Label>
                  <Input
                    placeholder="e.g., Followed by Kiddush"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Sort Order</Label>
                  <Input
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => setFormData({ ...formData, sort_order: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  {editingSchedule ? 'Update' : 'Add'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {schedules.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No schedules configured yet.</p>
            <p className="text-sm">Click "Add Time" to create your first minyan time.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Zman</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => (
                  <TableRow key={schedule.id} className={!schedule.is_active ? 'opacity-50' : ''}>
                    <TableCell className="font-medium">{DAY_LABELS[schedule.day_type] || schedule.day_type}</TableCell>
                    <TableCell>{SERVICE_LABELS[schedule.service_type] || schedule.service_type}</TableCell>
                    <TableCell>
                      <span className={schedule.is_zman ? 'text-orange-500 font-semibold' : ''}>
                        {schedule.time}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={schedule.is_zman}
                        disabled
                        className="pointer-events-none"
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={schedule.is_active}
                        onCheckedChange={() => handleToggleActive(schedule.id, schedule.is_active)}
                      />
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[200px] truncate">
                      {schedule.notes || '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenDialog(schedule)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(schedule.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
