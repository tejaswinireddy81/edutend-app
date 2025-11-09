import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Camera, CheckCircle2, XCircle, ScanFace } from "lucide-react";
import { BrowserMultiFormatReader } from "@zxing/library";
import { getCurrentLocation } from "@/utils/geolocation";
import { initializeFaceDetector, detectFace, captureFaceImage } from "@/utils/faceRecognition";
import { z } from "zod";

// Session code validation schema (10 character codes)
const sessionCodeSchema = z.string()
  .trim()
  .length(10, 'Session code must be 10 characters')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid session code format');

const ScanQR = () => {
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [verificationStep, setVerificationStep] = useState<'qr' | 'face' | 'location' | 'complete'>('qr');
  const [qrVerified, setQrVerified] = useState(false);
  const [faceVerified, setFaceVerified] = useState(false);
  const [locationVerified, setLocationVerified] = useState(false);
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [capturingFace, setCapturingFace] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      stopScanning();
      stopFaceCapture();
    };
  }, []);

  const startScanning = async () => {
    setScanning(true);
    setResult(null);

    try {
      const codeReader = new BrowserMultiFormatReader();
      const videoInputDevices = await codeReader.listVideoInputDevices();
      
      if (videoInputDevices.length === 0) {
        throw new Error("No camera found");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();

        await codeReader.decodeFromVideoDevice(
          videoInputDevices[0].deviceId,
          videoRef.current,
          (result, error) => {
            if (result) {
              stream.getTracks().forEach(track => track.stop());
              setScanning(false);
              setQrVerified(true);
              startFaceVerification(result.getText());
            }
          }
        );
      }
    } catch (error: any) {
      toast({
        title: "Camera Error",
        description: error.message || "Failed to access camera. Please check permissions.",
        variant: "destructive",
      });
      setScanning(false);
    }
  };

  const stopScanning = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  };

  const startFaceVerification = async (code: string) => {
    setSessionCode(code);
    setVerificationStep('face');
    
    try {
      await initializeFaceDetector();
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: 640, height: 480 } 
      });
      
      if (faceVideoRef.current) {
        faceVideoRef.current.srcObject = stream;
        faceStreamRef.current = stream;
        setCapturingFace(true);
        detectFaceLoop();
      }
    } catch (error: any) {
      toast({
        title: "Camera access denied",
        description: "Continuing without face verification",
        variant: "destructive",
      });
      // Skip face verification if camera fails
      markAttendance(code);
    }
  };

  const detectFaceLoop = async () => {
    if (!faceVideoRef.current || !capturingFace) return;
    
    try {
      const face = await detectFace(faceVideoRef.current);
      setFaceDetected(!!face);
    } catch (error) {
      console.error('Face detection error:', error);
    }
    
    if (capturingFace) {
      requestAnimationFrame(detectFaceLoop);
    }
  };

  const stopFaceCapture = () => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach(track => track.stop());
      faceStreamRef.current = null;
    }
    setCapturingFace(false);
    setFaceDetected(false);
  };

  const verifyFace = async () => {
    if (!faceVideoRef.current || !faceDetected || !sessionCode) {
      toast({
        title: "No face detected",
        description: "Please position your face in the frame",
        variant: "destructive",
      });
      return;
    }

    try {
      const faceImageData = await captureFaceImage(faceVideoRef.current);
      setFaceVerified(true);
      stopFaceCapture();
      
      // Now mark attendance with face data
      markAttendance(sessionCode, undefined, faceImageData);
    } catch (error: any) {
      toast({
        title: "Face capture failed",
        description: "Continuing without face verification",
        variant: "destructive",
      });
      stopFaceCapture();
      // Continue without face verification
      markAttendance(sessionCode);
    }
  };

  const markAttendance = async (code: string, location?: { latitude: number; longitude: number }, faceData?: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      setVerificationStep('location');
      toast({
        title: "Verifying attendance",
        description: "Please wait while we verify your details...",
      });

      // Get location if not provided
      if (!location) {
        try {
          location = await getCurrentLocation();
        } catch (error) {
          console.error('Location error:', error);
          toast({
            title: "Location unavailable",
            description: "Continuing without location verification.",
            variant: "destructive",
          });
        }
      }

      // Call Edge Function to verify and mark attendance
      const { data, error } = await supabase.functions.invoke('verify-attendance', {
        body: {
          sessionCode: code,
          location,
          faceData
        }
      });

      if (error) {
        throw error;
      }

      if (data.success) {
        setLocationVerified(data.verifications.location);
        if (data.verifications.face !== undefined) {
          setFaceVerified(data.verifications.face);
        }
        setVerificationStep('complete');
        setResult({
          success: true,
          message: data.message
        });
        toast({
          title: "Success",
          description: data.message,
        });
      } else {
        setResult({
          success: false,
          message: data.message
        });
        toast({
          title: "Failed",
          description: data.message,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Attendance marking error:', error);
      setResult({
        success: false,
        message: error.message || "Failed to mark attendance"
      });
      toast({
        title: "Error",
        description: error.message || "Failed to process attendance.",
        variant: "destructive",
      });
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validation = sessionCodeSchema.safeParse(manualCode);
    if (!validation.success) {
      toast({
        title: "Invalid Code",
        description: validation.error.errors[0].message,
        variant: "destructive",
      });
      return;
    }
    
    setQrVerified(true);
    await startFaceVerification(validation.data);
    setManualCode("");
  };

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <header className="bg-card shadow-soft">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/student/dashboard')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold">Scan QR Code</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Verification Progress */}
        <Card className="shadow-medium">
          <CardHeader>
            <CardTitle>Verification Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              {qrVerified ? (
                <CheckCircle2 className="h-5 w-5 text-accent" />
              ) : verificationStep === 'qr' ? (
                <div className="h-5 w-5 rounded-full border-2 border-primary animate-pulse" />
              ) : (
                <Camera className="h-5 w-5 text-muted-foreground" />
              )}
              <span className={qrVerified ? 'text-accent font-medium' : verificationStep === 'qr' ? 'font-medium' : 'text-muted-foreground'}>
                QR Code Scan
              </span>
            </div>
            <div className="flex items-center gap-3">
              {faceVerified ? (
                <CheckCircle2 className="h-5 w-5 text-accent" />
              ) : verificationStep === 'face' ? (
                <div className="h-5 w-5 rounded-full border-2 border-primary animate-pulse" />
              ) : (
                <ScanFace className="h-5 w-5 text-muted-foreground" />
              )}
              <span className={faceVerified ? 'text-accent font-medium' : verificationStep === 'face' ? 'font-medium' : 'text-muted-foreground'}>
                Face Verification
              </span>
            </div>
            <div className="flex items-center gap-3">
              {locationVerified ? (
                <CheckCircle2 className="h-5 w-5 text-accent" />
              ) : verificationStep === 'location' ? (
                <div className="h-5 w-5 rounded-full border-2 border-primary animate-pulse" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
              )}
              <span className={locationVerified ? 'text-accent font-medium' : verificationStep === 'location' ? 'font-medium' : 'text-muted-foreground'}>
                Location Verification
              </span>
            </div>
          </CardContent>
        </Card>

        {verificationStep === 'qr' && !result && (
          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle>Mark Your Attendance</CardTitle>
              <CardDescription>
                Scan the QR code shown by your teacher
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {!scanning && (
                <div className="space-y-4">
                  <Button 
                    className="w-full" 
                    size="lg"
                    onClick={startScanning}
                  >
                    <Camera className="mr-2 h-5 w-5" />
                    Start Camera
                  </Button>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">
                        Or enter code manually
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleManualSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="code">Session Code</Label>
                      <Input
                        id="code"
                        placeholder="Enter code"
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                      />
                    </div>
                    <Button type="submit" className="w-full" variant="outline">
                      Submit Code
                    </Button>
                  </form>
                </div>
              )}

              {scanning && (
                <div className="space-y-4">
                  <div className="relative aspect-square bg-black rounded-lg overflow-hidden">
                    <video 
                      ref={videoRef}
                      className="w-full h-full object-cover"
                      playsInline
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-64 h-64 border-2 border-primary rounded-lg" />
                    </div>
                  </div>
                  <p className="text-center text-sm text-muted-foreground">
                    Position the QR code within the frame
                  </p>
                  <Button 
                    variant="outline" 
                    className="w-full"
                    onClick={stopScanning}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {verificationStep === 'face' && !result && (
          <Card className="shadow-medium">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ScanFace className="h-5 w-5" />
                Face Verification
              </CardTitle>
              <CardDescription>Position your face in the frame to verify your identity</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
                <video
                  ref={faceVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {faceDetected && (
                  <div className="absolute inset-0 border-4 border-accent rounded-lg animate-pulse" />
                )}
                {capturingFace && !faceDetected && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-sm bg-background/80 px-4 py-2 rounded">
                      Position your face in the frame
                    </p>
                  </div>
                )}
              </div>
              <Button 
                onClick={verifyFace} 
                disabled={!faceDetected}
                className="w-full"
                size="lg"
              >
                <ScanFace className="mr-2 h-5 w-5" />
                {faceDetected ? 'Verify Face' : 'Detecting Face...'}
              </Button>
              <Button 
                onClick={() => {
                  stopFaceCapture();
                  if (sessionCode) markAttendance(sessionCode);
                }}
                variant="outline"
                className="w-full"
              >
                Skip Face Verification
              </Button>
            </CardContent>
          </Card>
        )}

        {result && (
          <Card className="shadow-medium">
            <CardContent className="pt-6 space-y-4">
              <div className={`p-6 rounded-lg text-center ${
                result.success 
                  ? 'bg-accent/10 border border-accent' 
                  : 'bg-destructive/10 border border-destructive'
              }`}>
                {result.success ? (
                  <CheckCircle2 className="h-16 w-16 mx-auto mb-4 text-accent" />
                ) : (
                  <XCircle className="h-16 w-16 mx-auto mb-4 text-destructive" />
                )}
                <p className="text-lg font-semibold">{result.message}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button 
                  className="w-full"
                  onClick={() => {
                    setResult(null);
                    setManualCode("");
                    setQrVerified(false);
                    setFaceVerified(false);
                    setLocationVerified(false);
                    setVerificationStep('qr');
                  }}
                >
                  Scan Another Code
                </Button>
                {!result.success && (
                  <Button 
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate('/student/join-class')}
                  >
                    Join a Class
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default ScanQR;