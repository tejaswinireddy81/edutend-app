import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Clock, RefreshCw, MapPin } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { nanoid } from "nanoid";
import { getCurrentLocation } from "@/utils/geolocation";

const GenerateQR = () => {
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [duration, setDuration] = useState("10");
  const [sessionCode, setSessionCode] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [enableLocation, setEnableLocation] = useState(false);
  const [locationRadius, setLocationRadius] = useState(50);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const fetchClasses = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data } = await supabase
        .from('classes')
        .select('*')
        .eq('teacher_id', session.user.id);

      setClasses(data || []);
    };

    fetchClasses();
  }, []);

  useEffect(() => {
    if (!isActive || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleEndSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isActive, timeLeft]);

  const handleGenerateQR = async () => {
    if (!selectedClass) {
      toast({
        title: "Select a class",
        description: "Please select a class to generate QR code.",
        variant: "destructive",
      });
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    let latitude = null;
    let longitude = null;

    if (enableLocation) {
      try {
        const location = await getCurrentLocation();
        latitude = location.latitude;
        longitude = location.longitude;
        toast({
          title: "Location captured",
          description: "Students must be within the specified radius to mark attendance.",
        });
      } catch (error) {
        toast({
          title: "Location unavailable",
          description: "QR will be generated without location verification.",
          variant: "destructive",
        });
      }
    }

    const code = nanoid(10);
    const { data, error } = await supabase
      .from('attendance_sessions')
      .insert({
        class_id: selectedClass,
        teacher_id: session.user.id,
        session_code: code,
        duration_minutes: parseInt(duration),
        is_active: true,
        latitude,
        longitude,
        location_radius_meters: enableLocation ? locationRadius : null,
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Error",
        description: "Failed to create session. Please try again.",
        variant: "destructive",
      });
      return;
    }

    setSessionCode(code);
    setSessionId(data.id);
    setIsActive(true);
    setTimeLeft(parseInt(duration) * 60);

    toast({
      title: "QR Code Generated!",
      description: "Students can now scan to mark attendance.",
    });
  };

  const handleEndSession = async () => {
    if (!sessionId) return;

    await supabase
      .from('attendance_sessions')
      .update({ is_active: false })
      .eq('id', sessionId);

    setIsActive(false);
    setSessionCode("");
    setSessionId("");
    setTimeLeft(0);

    toast({
      title: "Session Ended",
      description: "Attendance session has been closed.",
    });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <header className="bg-card shadow-soft">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/teacher/dashboard')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold">Generate QR Code</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isActive ? (
          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle>Create Attendance Session</CardTitle>
              <CardDescription>
                Select class, duration, and verification options
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="class">Select Class</Label>
                <Select value={selectedClass} onValueChange={setSelectedClass}>
                  <SelectTrigger id="class">
                    <SelectValue placeholder="Choose a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((cls) => (
                      <SelectItem key={cls.id} value={cls.id}>
                        {cls.name} - {cls.subject}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="duration">Session Duration</Label>
                <Select value={duration} onValueChange={setDuration}>
                  <SelectTrigger id="duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 minutes</SelectItem>
                    <SelectItem value="10">10 minutes</SelectItem>
                    <SelectItem value="15">15 minutes</SelectItem>
                    <SelectItem value="30">30 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="enableLocation" 
                    checked={enableLocation}
                    onCheckedChange={(checked) => setEnableLocation(checked === true)}
                  />
                  <Label htmlFor="enableLocation" className="flex items-center cursor-pointer">
                    <MapPin className="mr-2 h-4 w-4" />
                    Enable Location Verification
                  </Label>
                </div>
                {enableLocation && (
                  <div className="ml-6 space-y-2">
                    <Label htmlFor="locationRadius">Allowed Radius (meters)</Label>
                    <Input
                      id="locationRadius"
                      type="number"
                      value={locationRadius}
                      onChange={(e) => setLocationRadius(Number(e.target.value))}
                      min="10"
                      max="500"
                    />
                    <p className="text-xs text-muted-foreground">
                      Students must be within this radius to mark attendance
                    </p>
                  </div>
                )}
              </div>

              <div className="p-4 bg-muted rounded-lg space-y-2">
                <p className="text-sm font-medium">Verification Methods</p>
                <ul className="text-xs text-muted-foreground space-y-1">
                  <li>✓ QR Code Scan</li>
                  <li>{enableLocation ? '✓' : '✗'} Location Verification</li>
                </ul>
              </div>

              <Button 
                className="w-full" 
                size="lg"
                onClick={handleGenerateQR}
                disabled={!selectedClass}
              >
                Generate QR Code
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle>Active Session</CardTitle>
              <CardDescription>
                Students can scan this QR code to mark attendance
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex justify-center">
                <div className="p-6 bg-white rounded-2xl shadow-strong">
                  <QRCodeSVG 
                    value={sessionCode} 
                    size={256}
                    level="H"
                    includeMargin
                  />
                </div>
              </div>

              <div className="text-center space-y-2">
                <div className="flex items-center justify-center gap-2 text-lg font-medium">
                  <Clock className="h-5 w-5 text-primary" />
                  Time Remaining: {formatTime(timeLeft)}
                </div>
                <p className="text-sm text-muted-foreground">
                  Session Code: <span className="font-mono font-bold">{sessionCode}</span>
                </p>
              </div>

              <div className="flex gap-3">
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={handleGenerateQR}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Regenerate
                </Button>
                <Button 
                  variant="destructive" 
                  className="flex-1"
                  onClick={handleEndSession}
                >
                  End Session
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default GenerateQR;