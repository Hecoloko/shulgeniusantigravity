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
import { Checkbox } from "@/components/ui/checkbox";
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

const REGULAR_DAYS = [
  { value: 'sunday', label: 'Sunday' },
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'shabbos', label: 'Shabbos' },
];

const SPECIAL_DAYS = [
  { value: 'rosh_chodesh', label: 'Rosh Chodesh' },
  { value: 'fast_day', label: 'Fast Day' },
  { value: 'legal_holiday', label: 'Legal Holiday' },
  { value: 'selichos', label: 'Selichos' },
  { value: 'chol_hamoed', label: 'Chol Hamoed' },
  { value: 'yom_tov', label: 'Yom Tov' },
];

const ALL_DAYS = [...REGULAR_DAYS, ...SPECIAL_DAYS];

const SERVICE_OPTIONS = [
  { value: 'shacharis', label: 'Shacharis' },
  { value: 'mincha', label: 'Mincha' },
  { value: 'maariv', label: 'Maariv' },
  { value: 'shiur', label: 'Shiur / Event' },
];

const DAY_LABELS: Record<string, string> = Object.fromEntries(ALL_DAYS.map(d => [d.value, d.label]));
const SERVICE_LABELS: Record<string, string> = Object.fromEntries(SERVICE_OPTIONS.map(s => [s.value, s.label]));

// Common time options
const TIME_OPTIONS = [
  '5:00', '5:15', '5:30', '5:45',
  '6:00', '6:15', '6:30', '6:45',
  '7:00', '7:15', '7:30', '7:45',
  '8:00', '8:15', '8:30', '8:45',
  '9:00', '9:15', '9:30', '9:45',
  '10:00', '10:15', '10:30', '10:45',
  '11:00', '11:15', '11:30', '11:45',
  '12:00', '12:15', '12:30', '12:45',
  '1:00', '1:15', '1:30', '1:45',
  '2:00', '2:15', '2:30', '2:45',
  '3:00', '3:15', '3:30', '3:45',
  '4:00', '4:15', '4:30', '4:45',
  '5:00 PM', '5:15 PM', '5:30 PM', '5:45 PM',
  '6:00 PM', '6:15 PM', '6:30 PM', '6:45 PM',
  '7:00 PM', '7:15 PM', '7:30 PM', '7:45 PM',
  '8:00 PM', '8:15 PM', '8:30 PM', '8:45 PM',
  '9:00 PM', '9:15 PM', '9:30 PM', '9:45 PM',
  '10:00 PM', '10:15 PM', '10:30 PM', '10:45 PM',
];

const QUICK_DAY_PRESETS = [
  { label: 'Weekdays (Sun-Fri)', days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'] },
  { label: 'Mon-Thu', days: ['monday', 'tuesday', 'wednesday', 'thursday'] },
  { label: 'All Regular Days', days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'shabbos'] },
];

export function MinyanScheduleSettings() {
  const [schedules, setSchedules] = useState<MinyanSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shulId, setShulId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<MinyanSchedule | null>(null);
  
  // Form state
  const [selectedDays, setSelectedDays] = useState<string[]>(['sunday']);
  const [formData, setFormData] = useState({
    service_type: 'shacharis',
    time: '7:00',
    customTime: '',
    is_zman: false,
    is_active: true,
    notes: '',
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
      setSelectedDays([schedule.day_type]);
      const isPresetTime = TIME_OPTIONS.includes(schedule.time);
      setFormData({
        service_type: schedule.service_type,
        time: isPresetTime ? schedule.time : 'custom',
        customTime: isPresetTime ? '' : schedule.time,
        is_zman: schedule.is_zman,
        is_active: schedule.is_active,
        notes: schedule.notes || '',
      });
    } else {
      setEditingSchedule(null);
      setSelectedDays(['sunday']);
      setFormData({
        service_type: 'shacharis',
        time: '7:00',
        customTime: '',
        is_zman: false,
        is_active: true,
        notes: '',
      });
    }
    setDialogOpen(true);
  };

  const handleDayToggle = (day: string) => {
    if (editingSchedule) return; // Don't allow multi-select when editing
    setSelectedDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day]
    );
  };

  const handlePresetSelect = (days: string[]) => {
    if (editingSchedule) return;
    setSelectedDays(days);
  };

  const handleSave = async () => {
    if (!shulId || selectedDays.length === 0) {
      toast.error('Please select at least one day');
      return;
    }

    const finalTime = formData.time === 'custom' ? formData.customTime : formData.time;
    if (!finalTime) {
      toast.error('Please enter a time');
      return;
    }

    setSaving(true);

    if (editingSchedule) {
      // Update existing
      const { error } = await supabase
        .from('minyan_schedules')
        .update({
          day_type: selectedDays[0],
          service_type: formData.service_type,
          time: finalTime,
          is_zman: formData.is_zman,
          is_active: formData.is_active,
          notes: formData.notes || null,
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
      // Create new entries for all selected days
      const newSchedules = selectedDays.map((day, index) => ({
        shul_id: shulId,
        day_type: day,
        service_type: formData.service_type,
        time: finalTime,
        is_zman: formData.is_zman,
        is_active: formData.is_active,
        notes: formData.notes || null,
        sort_order: schedules.length + index,
      }));

      const { error } = await supabase
        .from('minyan_schedules')
        .insert(newSchedules);

      if (error) {
        toast.error('Failed to create schedule');
        console.error(error);
      } else {
        toast.success(`Created ${selectedDays.length} schedule${selectedDays.length > 1 ? 's' : ''}`);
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
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{editingSchedule ? 'Edit Schedule' : 'Add New Schedule'}</DialogTitle>
                <DialogDescription>
                  {editingSchedule ? 'Update the minyan time details' : 'Add a minyan time - select multiple days to add at once'}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-5 py-4">
                {/* Day Selection */}
                <div className="space-y-3">
                  <Label>Day{!editingSchedule && 's'}</Label>
                  
                  {!editingSchedule && (
                    <div className="flex flex-wrap gap-2 mb-2">
                      {QUICK_DAY_PRESETS.map(preset => (
                        <Button
                          key={preset.label}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handlePresetSelect(preset.days)}
                          className="text-xs"
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                  )}

                  {editingSchedule ? (
                    <Select
                      value={selectedDays[0]}
                      onValueChange={(value) => setSelectedDays([value])}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_DAYS.map(opt => (
                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-2">
                        {REGULAR_DAYS.map(day => (
                          <div key={day.value} className="flex items-center space-x-2">
                            <Checkbox
                              id={day.value}
                              checked={selectedDays.includes(day.value)}
                              onCheckedChange={() => handleDayToggle(day.value)}
                            />
                            <label htmlFor={day.value} className="text-sm cursor-pointer">
                              {day.label.slice(0, 3)}
                            </label>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t">
                        {SPECIAL_DAYS.map(day => (
                          <div key={day.value} className="flex items-center space-x-2">
                            <Checkbox
                              id={day.value}
                              checked={selectedDays.includes(day.value)}
                              onCheckedChange={() => handleDayToggle(day.value)}
                            />
                            <label htmlFor={day.value} className="text-sm cursor-pointer">
                              {day.label}
                            </label>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Service Type */}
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

                {/* Time Selection */}
                <div className="space-y-2">
                  <Label>Time</Label>
                  <div className="flex gap-2">
                    <Select
                      value={formData.time}
                      onValueChange={(value) => setFormData({ ...formData, time: value })}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select time" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        <SelectItem value="custom">Custom time...</SelectItem>
                        {TIME_OPTIONS.map(time => (
                          <SelectItem key={time} value={time}>{time}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {formData.time === 'custom' && (
                    <Input
                      placeholder="e.g., Sunrise, 10 min before Shkia"
                      value={formData.customTime}
                      onChange={(e) => setFormData({ ...formData, customTime: e.target.value })}
                      className="mt-2"
                    />
                  )}
                </div>

                {/* Toggles */}
                <div className="flex items-center justify-between py-2 border-t border-b">
                  <div className="space-y-0.5">
                    <Label>Zman-Based Time</Label>
                    <p className="text-xs text-muted-foreground">Highlight in orange (changes based on zmanim)</p>
                  </div>
                  <Switch
                    checked={formData.is_zman}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_zman: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Active</Label>
                    <p className="text-xs text-muted-foreground">Show on public schedule</p>
                  </div>
                  <Switch
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                  />
                </div>

                {/* Notes */}
                <div className="space-y-2">
                  <Label>Notes (optional)</Label>
                  <Input
                    placeholder="e.g., Followed by Kiddush"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  {editingSchedule ? 'Update' : `Add${selectedDays.length > 1 ? ` (${selectedDays.length} days)` : ''}`}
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
