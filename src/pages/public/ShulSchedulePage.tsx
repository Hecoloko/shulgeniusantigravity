import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Clock } from "lucide-react";

interface ShulContext {
  shul: {
    id: string;
    name: string;
  };
}

interface MinyanSchedule {
  id: string;
  day_type: string;
  service_type: string;
  time: string;
  is_zman: boolean;
  notes: string | null;
}

const DAY_ORDER = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'shabbos'];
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
};

const SERVICE_LABELS: Record<string, string> = {
  shacharis: 'Shacharis',
  mincha: 'Mincha',
  maariv: "Ma'ariv",
  shiur: 'Shiur',
};

export default function ShulSchedulePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [schedules, setSchedules] = useState<MinyanSchedule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSchedules();
  }, [shul.id]);

  const fetchSchedules = async () => {
    const { data, error } = await supabase
      .from('minyan_schedules')
      .select('*')
      .eq('shul_id', shul.id)
      .eq('is_active', true)
      .order('sort_order');

    if (error) {
      console.error('Error fetching schedules:', error);
    } else {
      setSchedules(data || []);
    }
    setLoading(false);
  };

  const regularDays = DAY_ORDER;
  const specialDays = ['yom_tov', 'rosh_chodesh'];

  const getScheduleForDay = (day: string, service: string) => {
    return schedules.find(s => s.day_type === day && s.service_type === service);
  };

  const hasSpecialSchedules = schedules.some(s => specialDays.includes(s.day_type));

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="py-12">
      <div className="container mx-auto px-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Davening Schedule</h1>
          <p className="text-muted-foreground">Join us for minyanim throughout the week</p>
        </div>

        <Tabs defaultValue="regular" className="max-w-4xl mx-auto">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="regular">Regular Minyanim</TabsTrigger>
            <TabsTrigger value="special" disabled={!hasSpecialSchedules}>
              Special Days
            </TabsTrigger>
          </TabsList>

          <TabsContent value="regular">
            {schedules.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-medium mb-2">No Schedule Available</h3>
                  <p className="text-muted-foreground">
                    Schedule information will be posted soon.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Weekly Schedule</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-2 font-semibold">Day</th>
                          <th className="text-center py-3 px-2 font-semibold">Shacharis</th>
                          <th className="text-center py-3 px-2 font-semibold">Mincha</th>
                          <th className="text-center py-3 px-2 font-semibold">Ma'ariv</th>
                        </tr>
                      </thead>
                      <tbody>
                        {regularDays.map((day) => {
                          const shacharis = getScheduleForDay(day, 'shacharis');
                          const mincha = getScheduleForDay(day, 'mincha');
                          const maariv = getScheduleForDay(day, 'maariv');
                          
                          // Skip days with no schedules
                          if (!shacharis && !mincha && !maariv) return null;

                          return (
                            <tr key={day} className="border-b last:border-0">
                              <td className="py-3 px-2 font-medium">{DAY_LABELS[day]}</td>
                              <td className="py-3 px-2 text-center">
                                {shacharis ? (
                                  <span className={shacharis.is_zman ? "text-accent font-medium" : ""}>
                                    {shacharis.time}
                                    {shacharis.notes && (
                                      <span className="block text-xs text-muted-foreground">
                                        {shacharis.notes}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                              <td className="py-3 px-2 text-center">
                                {mincha ? (
                                  <span className={mincha.is_zman ? "text-accent font-medium" : ""}>
                                    {mincha.time}
                                    {mincha.notes && (
                                      <span className="block text-xs text-muted-foreground">
                                        {mincha.notes}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                              <td className="py-3 px-2 text-center">
                                {maariv ? (
                                  <span className={maariv.is_zman ? "text-accent font-medium" : ""}>
                                    {maariv.time}
                                    {maariv.notes && (
                                      <span className="block text-xs text-muted-foreground">
                                        {maariv.notes}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 flex items-center gap-2 text-sm">
                    <span className="inline-block w-3 h-3 bg-accent rounded"></span>
                    <span className="text-muted-foreground">Times in orange are zman-based</span>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="special">
            <div className="grid gap-6">
              {specialDays.map((day) => {
                const daySchedules = schedules.filter(s => s.day_type === day);
                if (daySchedules.length === 0) return null;

                return (
                  <Card key={day}>
                    <CardHeader>
                      <CardTitle>{DAY_LABELS[day]}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-3 gap-4">
                        {['shacharis', 'mincha', 'maariv'].map((service) => {
                          const schedule = daySchedules.find(s => s.service_type === service);
                          return (
                            <div key={service} className="text-center">
                              <p className="font-medium mb-1">{SERVICE_LABELS[service]}</p>
                              <p className={schedule?.is_zman ? "text-accent font-medium" : "text-muted-foreground"}>
                                {schedule?.time || '-'}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
