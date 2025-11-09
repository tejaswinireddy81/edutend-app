import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCode, Calendar, User, LogOut, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id || null);
    });
  }, []);

  const { data: attendanceStats, isLoading } = useQuery({
    queryKey: ['attendance-stats', userId],
    queryFn: async () => {
      if (!userId) return null;

      // Get enrolled classes with attendance data in parallel
      const { data: enrollments } = await supabase
        .from('class_enrollments')
        .select('class_id, classes(name, subject)')
        .eq('student_id', userId);

      if (!enrollments || enrollments.length === 0) {
        return { classes: [], totalAttended: 0, totalSessions: 0 };
      }

      const classIds = enrollments.map(e => e.class_id);

      // Fetch all data in parallel instead of sequentially
      const [sessionsResult, recordsResult] = await Promise.all([
        supabase
          .from('attendance_sessions')
          .select('id, class_id')
          .in('class_id', classIds),
        supabase
          .from('attendance_records')
          .select('session_id')
          .eq('student_id', userId)
      ]);

      const sessions = sessionsResult.data || [];
      const records = recordsResult.data || [];
      const attendedSessionIds = new Set(records.map(r => r.session_id));

      // Calculate stats for each class
      const classStats = enrollments.map((enrollment) => {
        const classSessions = sessions.filter(s => s.class_id === enrollment.class_id);
        const totalSessions = classSessions.length;
        const attendedSessions = classSessions.filter(s => attendedSessionIds.has(s.id)).length;
        const percentage = totalSessions ? Math.round((attendedSessions / totalSessions) * 100) : 0;

        return {
          classId: enrollment.class_id,
          className: enrollment.classes?.name || 'Unknown',
          subject: enrollment.classes?.subject || 'Unknown',
          attended: attendedSessions,
          total: totalSessions,
          percentage
        };
      });

      const totalAttended = classStats.reduce((sum, c) => sum + c.attended, 0);
      const totalSessions = classStats.reduce((sum, c) => sum + c.total, 0);

      return { classes: classStats, totalAttended, totalSessions };
    },
    enabled: !!userId,
    staleTime: 30000 // Cache for 30 seconds
  });

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Logged out successfully");
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">Student Dashboard</h1>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate("/profile")}>
              <User className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Attendance Statistics */}
        <div className="mb-8 space-y-6">
          {isLoading ? (
            <>
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-4 w-32 mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-20 mt-2" />
                </CardContent>
              </Card>
              <div className="space-y-4">
                <Skeleton className="h-6 w-48" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2].map((i) => (
                    <Card key={i}>
                      <CardHeader>
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-4 w-24 mt-2" />
                      </CardHeader>
                      <CardContent>
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-4 w-full mt-2" />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Overall Attendance</CardTitle>
                  <CardDescription>
                    {attendanceStats?.totalAttended || 0} / {attendanceStats?.totalSessions || 0} sessions attended
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Progress 
                    value={attendanceStats?.totalSessions ? (attendanceStats.totalAttended / attendanceStats.totalSessions) * 100 : 0} 
                    className="h-4"
                  />
                  <p className="text-sm text-muted-foreground mt-2">
                    {attendanceStats?.totalSessions ? Math.round((attendanceStats.totalAttended / attendanceStats.totalSessions) * 100) : 0}% attendance rate
                  </p>
                </CardContent>
              </Card>

              {/* Per-class attendance */}
              {attendanceStats && attendanceStats.classes.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold">Class-wise Attendance</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {attendanceStats.classes.map((classData) => (
                      <Card key={classData.classId}>
                        <CardHeader>
                          <CardTitle className="text-base">{classData.className}</CardTitle>
                          <CardDescription>{classData.subject}</CardDescription>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2">
                            <Progress value={classData.percentage} className="h-3" />
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">
                                {classData.attended} / {classData.total} sessions
                              </span>
                              <span className="font-medium">{classData.percentage}%</span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Action Cards */}
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate("/student/join-class")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-5 w-5" />
                Join Class
              </CardTitle>
              <CardDescription>Enter a class code to join</CardDescription>
            </CardHeader>
          </Card>

          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate("/student/scan-qr")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5" />
                Mark Attendance
              </CardTitle>
              <CardDescription>Scan QR code to mark your attendance</CardDescription>
            </CardHeader>
          </Card>

          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate("/timetable")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Timetable
              </CardTitle>
              <CardDescription>View your class schedule</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default StudentDashboard;