import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Users, User } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

interface MemberFamilyTabProps {
  member: any;
}

export const MemberFamilyTab = ({ member }: MemberFamilyTabProps) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [spouse, setSpouse] = useState<any>(null);
  const [familyMembers, setFamilyMembers] = useState<any[]>([]);
  const [parentFamily, setParentFamily] = useState<any>(null);

  useEffect(() => {
    fetchFamilyData();
  }, [member]);

  const fetchFamilyData = async () => {
    try {
      // Fetch spouse if spouse_id exists
      if (member.spouse_id) {
        const { data: spouseData, error: spouseError } = await supabase
          .from('people')
          .select('*')
          .eq('id', member.spouse_id)
          .single();

        if (spouseError) throw spouseError;
        setSpouse(spouseData);
      }

      // Fetch family members (children or dependents)
      const { data: familyData, error: familyError } = await supabase
        .from('people')
        .select('*')
        .eq('parent_family_id', member.id)
        .order('first_name', { ascending: true });

      if (familyError) throw familyError;
      setFamilyMembers(familyData || []);

      // Fetch parent family if this member is part of another family
      if (member.parent_family_id) {
        const { data: parentData, error: parentError } = await supabase
          .from('people')
          .select('*')
          .eq('id', member.parent_family_id)
          .single();

        if (parentError) throw parentError;
        setParentFamily(parentData);
      }
    } catch (error: any) {
      console.error('Error fetching family data:', error);
      toast.error('Failed to load family information');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="shadow-elegant">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Spouse Card */}
      {spouse && (
        <Card className="shadow-elegant">
          <CardHeader>
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              <CardTitle>Spouse</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-lg font-semibold">
                  {spouse.first_name} {spouse.last_name}
                </div>
                {spouse.email && (
                  <div className="text-sm text-muted-foreground">{spouse.email}</div>
                )}
                {spouse.mobile && (
                  <div className="text-sm text-muted-foreground">{spouse.mobile}</div>
                )}
              </div>
              <Button variant="outline" onClick={() => navigate(`/members/${spouse.id}`)}>
                View Profile
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Parent Family Card */}
      {parentFamily && (
        <Card className="shadow-elegant">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <CardTitle>Parent Family</CardTitle>
            </div>
            <CardDescription>This member is part of another family unit</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-lg font-semibold">
                  {parentFamily.first_name} {parentFamily.last_name} Family
                </div>
                {parentFamily.email && (
                  <div className="text-sm text-muted-foreground">{parentFamily.email}</div>
                )}
              </div>
              <Button variant="outline" onClick={() => navigate(`/members/${parentFamily.id}`)}>
                View Family
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Family Members Card */}
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <CardTitle>Family Members</CardTitle>
          </div>
          <CardDescription>
            {familyMembers.length > 0 
              ? `${familyMembers.length} member${familyMembers.length !== 1 ? 's' : ''} in this family`
              : 'No family members linked to this account'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {familyMembers.length > 0 ? (
            <div className="space-y-4">
              {familyMembers.map((familyMember) => (
                <div key={familyMember.id} className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <div className="font-semibold">
                      {familyMember.first_name} {familyMember.last_name}
                    </div>
                    {familyMember.date_of_birth && (
                      <div className="text-sm text-muted-foreground">
                        Born: {familyMember.date_of_birth}
                      </div>
                    )}
                    {familyMember.email && (
                      <div className="text-sm text-muted-foreground">{familyMember.email}</div>
                    )}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate(`/members/${familyMember.id}`)}>
                    View Profile
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No family members found
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
