import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Trash2, Plus, Copy, ArrowLeft } from "lucide-react";
import { z } from "zod";

const classSchema = z.object({
  name: z.string().trim().min(1, "Class name cannot be empty").max(100, "Class name must be less than 100 characters"),
  subject: z.string().trim().min(1, "Subject cannot be empty").max(100, "Subject must be less than 100 characters"),
});

const ManageClasses = () => {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<any[]>([]);
  const [newClass, setNewClass] = useState({ name: "", subject: "" });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    console.log("Current user:", user);
    if (!user) {
      console.log("No user found");
      return;
    }

    const { data, error } = await supabase
      .from("classes")
      .select("*")
      .eq("teacher_id", user.id)
      .order("created_at", { ascending: false });

    console.log("Fetch classes result:", { data, error });

    if (error) {
      console.error("Error fetching classes:", error);
      toast.error(`Failed to fetch classes: ${error.message}`);
      return;
    }

    setClasses(data || []);
  };

  const handleCreateClass = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault();
    
    // Validate inputs
    const validation = classSchema.safeParse(newClass);
    
    if (!validation.success) {
      const firstError = validation.error.errors[0];
      toast.error(firstError.message);
      return;
    }
    
    const { data: { user } } = await supabase.auth.getUser();
    console.log("Creating class for user:", user);
    if (!user) return;

    const { error } = await supabase
      .from("classes")
      .insert({
        teacher_id: user.id,
        name: validation.data.name,
        subject: validation.data.subject,
      });

    console.log("Create class result:", { error });

    if (error) {
      console.error("Error creating class:", error);
      toast.error(`Failed to create class: ${error.message}`);
      return;
    }

    toast.success("Class created successfully!");
    setNewClass({ name: "", subject: "" });
    setOpen(false);
    fetchClasses();
  };

  const handleDeleteClass = async (id: string) => {
    const { error } = await supabase.from("classes").delete().eq("id", id);

    if (error) {
      toast.error("Failed to delete class");
      return;
    }

    toast.success("Class deleted successfully");
    fetchClasses();
  };

  const copyClassCode = (classId: string) => {
    navigator.clipboard.writeText(classId);
    toast.success("Class code copied! Share this with students to join.");
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/teacher/dashboard")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-2xl font-bold">Manage Classes</h1>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add Class
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleCreateClass}>
                <DialogHeader>
                  <DialogTitle>Create New Class</DialogTitle>
                  <DialogDescription>Add a new class to your schedule</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Class Name</Label>
                    <Input
                      id="name"
                      placeholder="e.g., Computer Science 101"
                      value={newClass.name}
                      onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="subject">Subject</Label>
                    <Input
                      id="subject"
                      placeholder="e.g., Programming"
                      value={newClass.subject}
                      onChange={(e) => setNewClass({ ...newClass, subject: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" onClick={handleCreateClass}>Create Class</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {classes.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground mb-4">
                No classes yet. Create your first class to get started.
              </p>
              <Button onClick={() => setOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add Your First Class
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {classes.map((classItem) => (
              <Card key={classItem.id}>
                <CardHeader>
                  <CardTitle>{classItem.name}</CardTitle>
                  <CardDescription>{classItem.subject}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 p-3 bg-muted rounded-md">
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground">Class Code</p>
                      <code className="text-sm font-mono">{classItem.id}</code>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyClassCode(classItem.id)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Share this code with students so they can join your class
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDeleteClass(classItem.id)}
                    className="w-full"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Class
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default ManageClasses;
