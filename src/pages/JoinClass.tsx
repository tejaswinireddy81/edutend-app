import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";
import { z } from "zod";

const classCodeSchema = z.string()
  .trim()
  .uuid("Invalid class code format");

const JoinClass = () => {
  const navigate = useNavigate();
  const [classCode, setClassCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate class code format
    const validation = classCodeSchema.safeParse(classCode);
    if (!validation.success) {
      toast.error("Invalid class code format");
      return;
    }

    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("You must be logged in");
        navigate("/login");
        return;
      }

      // Check if class exists
      const { data: classData, error: classError } = await supabase
        .from("classes")
        .select("id, name, subject")
        .eq("id", validation.data)
        .maybeSingle();

      if (classError || !classData) {
        toast.error("Invalid class code");
        return;
      }

      // Check if already enrolled
      const { data: existingEnrollment, error: enrollCheckError } = await supabase
        .from("class_enrollments")
        .select("id")
        .eq("class_id", classData.id)
        .eq("student_id", user.id)
        .maybeSingle();

      if (existingEnrollment) {
        toast.info("You're already enrolled in this class");
        navigate("/student/dashboard");
        return;
      }

      if (enrollCheckError && enrollCheckError.code !== "PGRST116") {
        // PGRST116 is 'Results contain 0 rows' which is fine for maybeSingle
        console.error("Enrollment check error:", enrollCheckError);
      }

      // Enroll student
      const { error: enrollError } = await supabase
        .from("class_enrollments")
        .insert({
          class_id: classData.id,
          student_id: user.id
        });

      if (enrollError) {
        const msg = enrollError.message?.toLowerCase() || "";
        if (msg.includes("row-level security")) {
          toast.error("Access denied. Please ensure you're logged in and using a valid class code.");
        } else if (enrollError.code === "23505") {
          toast.info("You're already enrolled in this class");
          navigate("/student/dashboard");
        } else {
          toast.error("Failed to join class");
        }
        return;
      }

      toast.success(`Successfully joined ${classData.name}!`);
      navigate("/student/dashboard");
    } catch (error) {
      console.error("Join class error:", error);
      toast.error("An error occurred while joining the class");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-md mx-auto space-y-6 pt-8">
        <Button
          variant="ghost"
          onClick={() => navigate("/student/dashboard")}
          className="mb-4"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>Join a Class</CardTitle>
            <CardDescription>
              Enter the class code provided by your teacher
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleJoinClass} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="classCode">Class Code</Label>
                <Input
                  id="classCode"
                  placeholder="Enter class code"
                  value={classCode}
                  onChange={(e) => setClassCode(e.target.value)}
                  disabled={loading}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Joining class...
                  </>
                ) : (
                  "Join Class"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default JoinClass;
