import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Clock, Info } from "lucide-react";

interface ShulContext {
  shul: {
    id: string;
    name: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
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
const SPECIAL_DAY_ORDER = ['rosh_chodesh', 'fast_day', 'legal_holiday', 'selichos', 'chol_hamoed', 'yom_tov'];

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
  maariv: "Maariv",
  shiur: 'Shiur',
};

type TabType = 'regular' | 'special' | 'shiurim';

export default function ShulSchedulePage() {
  const { shul } = useOutletContext<ShulContext>();
  const [schedules, setSchedules] = useState<MinyanSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('regular');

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

  // Group schedules by day and service for regular days
  const getTimesForDayService = (day: string, service: string) => {
    return schedules
      .filter(s => s.day_type === day && s.service_type === service)
      .map(s => ({ time: s.time, is_zman: s.is_zman, notes: s.notes }));
  };

  const hasSpecialSchedules = schedules.some(s => SPECIAL_DAY_ORDER.includes(s.day_type));
  const hasShiurim = schedules.some(s => s.service_type === 'shiur');

  const renderTimes = (times: { time: string; is_zman: boolean; notes: string | null }[]) => {
    if (times.length === 0) return <span className="text-muted-foreground">-</span>;
    
    return (
      <span className="flex flex-wrap justify-center gap-1">
        {times.map((t, idx) => (
          <span key={idx}>
            <span className={t.is_zman ? "text-orange-500 font-semibold" : ""}>
              {t.time}
            </span>
            {idx < times.length - 1 && <span className="text-muted-foreground">, </span>}
          </span>
        ))}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-primary mb-2">{shul.name}</h1>
            {shul.address && (
              <p className="text-muted-foreground">
                {shul.address}{shul.city && `, ${shul.city}`}{shul.state && `, ${shul.state}`} {shul.zip}
              </p>
            )}
          </div>

          {/* Info Banner */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-6 flex items-start gap-2">
            <Info className="h-5 w-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-blue-700">
              Please click highlighted minyanim for more information on the specific minyan. 
              <span className="text-orange-500 font-medium"> Orange times</span> are zman-based.
            </p>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-6 mb-2 border-b border-border">
            <button
              onClick={() => setActiveTab('regular')}
              className={`pb-2 px-1 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'regular' 
                  ? 'text-orange-500 border-orange-500' 
                  : 'text-muted-foreground border-transparent hover:text-foreground'
              }`}
            >
              Regular Minyanim
            </button>
            <button
              onClick={() => setActiveTab('special')}
              disabled={!hasSpecialSchedules}
              className={`pb-2 px-1 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'special' 
                  ? 'text-orange-500 border-orange-500' 
                  : 'text-muted-foreground border-transparent hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              Special Days*
            </button>
            <button
              onClick={() => setActiveTab('shiurim')}
              disabled={!hasShiurim}
              className={`pb-2 px-1 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'shiurim' 
                  ? 'text-orange-500 border-orange-500' 
                  : 'text-muted-foreground border-transparent hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              Shiurim / Events
            </button>
            <span className="text-xs text-muted-foreground ml-auto hidden md:block">
              *Special days includes Rosh Chodesh, Fast Days, Legal Holidays, Selichos, Chol Hamoed
            </span>
          </div>

          <p className="text-xs text-muted-foreground mb-4 md:hidden">
            *Special days includes Rosh Chodesh, Fast Days, Legal Holidays, Selichos, Chol Hamoed
          </p>

          {/* Content */}
          {activeTab === 'regular' && (
            <>
              {schedules.length === 0 ? (
                <div className="py-12 text-center border rounded-lg bg-card">
                  <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-medium mb-2">No Schedule Available</h3>
                  <p className="text-muted-foreground">
                    Schedule information will be posted soon.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-primary text-primary-foreground">
                        <th className="text-left py-3 px-4 font-semibold">Day</th>
                        <th className="text-center py-3 px-4 font-semibold">Shacharis</th>
                        <th className="text-center py-3 px-4 font-semibold">Mincha</th>
                        <th className="text-center py-3 px-4 font-semibold">Maariv</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DAY_ORDER.map((day, index) => {
                        const shacharis = getTimesForDayService(day, 'shacharis');
                        const mincha = getTimesForDayService(day, 'mincha');
                        const maariv = getTimesForDayService(day, 'maariv');
                        
                        return (
                          <tr 
                            key={day} 
                            className={`border-b last:border-0 ${index % 2 === 1 ? 'bg-muted/30' : 'bg-card'}`}
                          >
                            <td className="py-3 px-4 font-medium">{DAY_LABELS[day]}</td>
                            <td className="py-3 px-4 text-center">{renderTimes(shacharis)}</td>
                            <td className="py-3 px-4 text-center">{renderTimes(mincha)}</td>
                            <td className="py-3 px-4 text-center">{renderTimes(maariv)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {activeTab === 'special' && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="text-left py-3 px-4 font-semibold">Day</th>
                    <th className="text-center py-3 px-4 font-semibold">Shacharis</th>
                    <th className="text-center py-3 px-4 font-semibold">Mincha</th>
                    <th className="text-center py-3 px-4 font-semibold">Maariv</th>
                  </tr>
                </thead>
                <tbody>
                  {SPECIAL_DAY_ORDER.map((day, index) => {
                    const shacharis = getTimesForDayService(day, 'shacharis');
                    const mincha = getTimesForDayService(day, 'mincha');
                    const maariv = getTimesForDayService(day, 'maariv');
                    
                    if (shacharis.length === 0 && mincha.length === 0 && maariv.length === 0) return null;

                    return (
                      <tr 
                        key={day} 
                        className={`border-b last:border-0 ${index % 2 === 1 ? 'bg-muted/30' : 'bg-card'}`}
                      >
                        <td className="py-3 px-4 font-medium">{DAY_LABELS[day]}</td>
                        <td className="py-3 px-4 text-center">{renderTimes(shacharis)}</td>
                        <td className="py-3 px-4 text-center">{renderTimes(mincha)}</td>
                        <td className="py-3 px-4 text-center">{renderTimes(maariv)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'shiurim' && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-primary text-primary-foreground">
                    <th className="text-left py-3 px-4 font-semibold">Day</th>
                    <th className="text-center py-3 px-4 font-semibold">Shiur / Event</th>
                    <th className="text-center py-3 px-4 font-semibold">Time</th>
                    <th className="text-left py-3 px-4 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules
                    .filter(s => s.service_type === 'shiur')
                    .map((schedule, index) => (
                      <tr 
                        key={schedule.id} 
                        className={`border-b last:border-0 ${index % 2 === 1 ? 'bg-muted/30' : 'bg-card'}`}
                      >
                        <td className="py-3 px-4 font-medium">{DAY_LABELS[schedule.day_type] || schedule.day_type}</td>
                        <td className="py-3 px-4 text-center">Shiur</td>
                        <td className="py-3 px-4 text-center">
                          <span className={schedule.is_zman ? "text-orange-500 font-semibold" : ""}>
                            {schedule.time}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">{schedule.notes || '-'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Notes Section */}
          <div className="mt-6">
            <h3 className="text-orange-500 font-semibold mb-2">Notes</h3>
            <div className="text-sm text-muted-foreground">
              {schedules.some(s => s.notes && DAY_ORDER.includes(s.day_type)) ? (
                <ul className="list-disc pl-5 space-y-1">
                  {schedules
                    .filter(s => s.notes && DAY_ORDER.includes(s.day_type))
                    .map(s => (
                      <li key={s.id}>
                        <span className="font-medium">{DAY_LABELS[s.day_type]} {SERVICE_LABELS[s.service_type]}:</span> {s.notes}
                      </li>
                    ))}
                </ul>
              ) : (
                <p>No additional notes.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
