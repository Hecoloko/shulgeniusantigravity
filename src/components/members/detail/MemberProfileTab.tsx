import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Edit } from "lucide-react";
import { useState } from "react";
import { EditMemberDialog } from "@/components/members/EditMemberDialog";

interface MemberProfileTabProps {
  member: any;
  onUpdate: () => void;
}

export const MemberProfileTab = ({ member, onUpdate }: MemberProfileTabProps) => {
  const [showEdit, setShowEdit] = useState(false);

  return (
    <>
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>View and manage member details</CardDescription>
            </div>
            <Button onClick={() => setShowEdit(true)}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Profile
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-4 text-lg">Contact Information</h3>
              <div className="space-y-3">
                <div>
                  <div className="text-sm text-muted-foreground">Email</div>
                  <div className="font-medium">{member.email || 'Not provided'}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Phone</div>
                  <div className="font-medium">{member.phone || 'Not provided'}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Mobile</div>
                  <div className="font-medium">{member.mobile || 'Not provided'}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Address</div>
                  <div className="font-medium">
                    {member.address ? (
                      <>
                        {member.address}<br />
                        {member.city}, {member.state} {member.zip}<br />
                        {member.country}
                      </>
                    ) : (
                      'Not provided'
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold mb-4 text-lg">Additional Information</h3>
              <div className="space-y-3">
                <div>
                  <div className="text-sm text-muted-foreground">Hebrew Name</div>
                  <div className="font-medium">{member.hebrew_name || 'Not provided'}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Date of Birth</div>
                  <div className="font-medium">
                    {member.date_of_birth || 'Not provided'}
                    {member.hebrew_birthday && ` (${member.hebrew_birthday})`}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Anniversary Date</div>
                  <div className="font-medium">{member.anniversary_date || 'Not provided'}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Yahrzeit Date</div>
                  <div className="font-medium">
                    {member.yahrzeit_date || 'Not provided'}
                    {member.yahrzeit_hebrew && ` (${member.yahrzeit_hebrew})`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {member.notes && (
            <div className="mt-6 pt-6 border-t">
              <h3 className="font-semibold mb-2 text-lg">Notes</h3>
              <p className="text-muted-foreground whitespace-pre-wrap">{member.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <EditMemberDialog
        open={showEdit}
        onOpenChange={setShowEdit}
        onMemberUpdated={() => {
          onUpdate();
          setShowEdit(false);
        }}
        member={member}
      />
    </>
  );
};
