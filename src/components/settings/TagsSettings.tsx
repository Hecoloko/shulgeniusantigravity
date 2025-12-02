import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export function TagsSettings() {
  const [loading, setLoading] = useState(true);
  const [tags, setTags] = useState<any[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [newTagCategory, setNewTagCategory] = useState("");
  const [newTagColor, setNewTagColor] = useState("#6B7280");

  useEffect(() => {
    fetchTags();
  }, []);

  const fetchTags = async () => {
    try {
      const { data, error } = await supabase
        .from('tags')
        .select('*')
        .order('category, name');

      if (error) throw error;
      setTags(data || []);
    } catch (error: any) {
      console.error('Error fetching tags:', error);
      toast.error('Failed to load tags');
    } finally {
      setLoading(false);
    }
  };

  const addTag = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newTagName) {
      toast.error("Please enter a tag name");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userData } = await supabase
        .from('users')
        .select('shul_id')
        .eq('id', user.id)
        .single();

      if (!userData?.shul_id) throw new Error("No shul associated with user");

      const { error } = await supabase
        .from('tags')
        .insert({
          shul_id: userData.shul_id,
          name: newTagName,
          category: newTagCategory || null,
          color: newTagColor
        });

      if (error) throw error;
      
      toast.success("Tag added successfully");
      setNewTagName("");
      setNewTagCategory("");
      setNewTagColor("#6B7280");
      fetchTags();
    } catch (error: any) {
      console.error('Error adding tag:', error);
      toast.error('Failed to add tag');
    }
  };

  const deleteTag = async (tagId: string) => {
    if (!confirm('Are you sure you want to delete this tag?')) return;

    try {
      const { error } = await supabase
        .from('tags')
        .delete()
        .eq('id', tagId);

      if (error) throw error;
      toast.success('Tag deleted successfully');
      fetchTags();
    } catch (error: any) {
      console.error('Error deleting tag:', error);
      toast.error('Failed to delete tag');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const groupedTags = tags.reduce((acc, tag) => {
    const category = tag.category || 'Uncategorized';
    if (!acc[category]) acc[category] = [];
    acc[category].push(tag);
    return acc;
  }, {} as Record<string, any[]>);

  return (
    <div className="space-y-6">
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Add New Tag</CardTitle>
          <CardDescription>
            Create tags to organize members, invoices, and other records
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={addTag} className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="tag_name">Tag Name *</Label>
                <Input
                  id="tag_name"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="e.g., VIP Member"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tag_category">Category</Label>
                <Input
                  id="tag_category"
                  value={newTagCategory}
                  onChange={(e) => setNewTagCategory(e.target.value)}
                  placeholder="e.g., Membership"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tag_color">Color</Label>
                <div className="flex gap-2">
                  <Input
                    id="tag_color"
                    type="color"
                    value={newTagColor}
                    onChange={(e) => setNewTagColor(e.target.value)}
                    className="w-20 h-10"
                  />
                  <Input
                    value={newTagColor}
                    onChange={(e) => setNewTagColor(e.target.value)}
                    placeholder="#6B7280"
                    className="flex-1"
                  />
                </div>
              </div>
            </div>
            <Button type="submit" className="bg-gradient-primary">
              <Plus className="h-4 w-4 mr-2" />
              Add Tag
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Existing Tags</CardTitle>
          <CardDescription>
            {tags.length} tag{tags.length !== 1 ? 's' : ''} configured
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tags.length > 0 ? (
            <div className="space-y-6">
              {Object.entries(groupedTags).map(([category, categoryTags]) => (
                <div key={category}>
                  <h3 className="text-sm font-semibold text-muted-foreground mb-3">
                    {category}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {(categoryTags as any[]).map((tag) => (
                      <div key={tag.id} className="flex items-center gap-2">
                        <Badge 
                          style={{ backgroundColor: tag.color }}
                          className="text-white"
                        >
                          {tag.name}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteTag(tag.id)}
                          className="h-6 w-6 p-0"
                        >
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No tags yet. Add your first tag above.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}