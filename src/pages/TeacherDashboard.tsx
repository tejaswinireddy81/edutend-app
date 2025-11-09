import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { QrCode, Users, BarChart3, LogOut, User, Calendar } from "lucide-react";

const TeacherDashboard = () => {
  const [profile, setProfile] = useState<any>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [attendanceStats, setAttendanceStats] = useState<{ [key: string]: number }>({});
  const [sessionAttendees, setSessionAttendees] = useState<{ [key: string]: any[] }>({});
  const [totalStudents, setTotalStudents] = useState(0);
  const [totalAttendance, setTotalAttendance] = useState(0);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      setProfile(profileData);

      const { data: classesData } = await supabase
        .from('classes')
        .select('*')
        .eq('teacher_id', session.user.id);

      setClasses(classesData || []);

      const { data: sessionsData } = await supabase
        .from('attendance_sessions')
        .select('*, classes(*)')
        .eq('teacher_id', session.user.id)
        .eq('is_active', true);

      setActiveSessions(sessionsData || []);

      // Fetch attendance statistics and attendee details for active sessions
      if (sessionsData && sessionsData.length > 0) {
        const stats: { [key: string]: number } = {};
        const attendees: { [key: string]: any[] } = {};
        
        for (const sess of sessionsData) {
          const { data: records, count } = await supabase
            .from('attendance_records')
            .select('*, profiles(full_name, email, usn)')
            .eq('session_id', sess.id);
          
          stats[sess.id] = count || 0;
          attendees[sess.id] = records || [];
        }
        
        setAttendanceStats(stats);
        setSessionAttendees(attendees);
      }

      // Fetch total enrollment count across all classes
      if (classesData && classesData.length > 0) {
        const classIds = classesData.map(c => c.id);
        const { count: enrollmentCount } = await supabase
          .from('class_enrollments')
          .select('*', { count: 'exact', head: true })
          .in('class_id', classIds);
        
        setTotalStudents(enrollmentCount || 0);

        // Fetch total attendance records
        const { count: attendanceCount } = await supabase
          .from('attendance_records')
          .select('*', { count: 'exact', head: true })
          .in('session_id', sessionsData?.map(s => s.id) || []);
        
        setTotalAttendance(attendanceCount || 0);
      }
    };

    fetchData();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
    toast({
      title: "Logged out",
      description: "You have been successfully logged out.",
    });
  };

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <header className="bg-card shadow-soft">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-primary rounded-lg">
              <QrCode className="h-6 w-6 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold">AttendEase</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/profile')}>
              <User className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Welcome back, {profile?.full_name}!</h2>
          <p className="text-muted-foreground">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="shadow-soft">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Classes</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{classes.length}</div>
              <p className="text-xs text-muted-foreground">Active classes</p>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Sessions</CardTitle>
              <QrCode className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeSessions.length}</div>
              <p className="text-xs text-muted-foreground">
                {totalAttendance} students attended today
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Institution</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold truncate">{profile?.institution}</div>
              <p className="text-xs text-muted-foreground">Your workplace</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Generate QR codes and manage classes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button 
                className="w-full" 
                size="lg"
                onClick={() => navigate('/teacher/generate-qr')}
              >
                <QrCode className="mr-2 h-5 w-5" />
                Generate QR Code
              </Button>
              <Button 
                variant="outline" 
                className="w-full" 
                size="lg"
                onClick={() => navigate('/teacher/classes')}
              >
                <Users className="mr-2 h-5 w-5" />
                Manage Classes
              </Button>
              <Button 
                variant="outline" 
                className="w-full" 
                size="lg"
                onClick={() => navigate('/timetable')}
              >
                <Calendar className="mr-2 h-5 w-5" />
                Manage Timetable
              </Button>
            </CardContent>
          </Card>

          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle>Active Sessions</CardTitle>
              <CardDescription>Currently running attendance sessions</CardDescription>
            </CardHeader>
            <CardContent>
              {activeSessions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No active sessions. Generate a QR code to start taking attendance.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeSessions.map((session) => (
                    <div 
                      key={session.id}
                      className="p-4 border rounded-lg"
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1">
                          <p className="font-medium text-lg">{session.classes?.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Started {new Date(session.start_time).toLocaleTimeString()}
                          </p>
                          <p className="text-sm font-semibold text-primary mt-1">
                            {attendanceStats[session.id] || 0} students attended
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/teacher/session/${session.id}`)}
                        >
                          View
                        </Button>
                      </div>
                      
                      {sessionAttendees[session.id] && sessionAttendees[session.id].length > 0 && (
                        <div className="mt-3 pt-3 border-t">
                          <p className="text-sm font-medium mb-2">Students Present:</p>
                          <div className="space-y-1 max-h-32 overflow-y-auto">
                            {sessionAttendees[session.id].map((record) => (
                              <div 
                                key={record.id}
                                className="text-sm flex items-center justify-between gap-2 py-1"
                              >
                                <div className="flex items-center gap-2 flex-1">
                                  <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                                  <div className="flex flex-col">
                                    <span className="font-medium">{record.profiles?.full_name}</span>
                                    {record.profiles?.usn && (
                                      <span className="text-xs text-muted-foreground">
                                        USN: {record.profiles.usn}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <span className="text-muted-foreground text-xs flex-shrink-0">
                                  {new Date(record.marked_at).toLocaleTimeString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default TeacherDashboard;