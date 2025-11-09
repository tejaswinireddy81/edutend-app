import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save, Camera, ScanFace } from "lucide-react";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { initializeFaceDetector, detectFace, captureFaceImage } from "@/utils/faceRecognition";

const profileSchema = z.object({
  fullName: z.string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be less than 100 characters")
    .regex(/^[a-zA-Z\s'-]+$/, "Name can only contain letters, spaces, hyphens, and apostrophes"),
  institution: z.string()
    .trim()
    .min(2, "Institution must be at least 2 characters")
    .max(200, "Institution must be less than 200 characters")
});

const Profile = () => {
  const [profile, setProfile] = useState<any>(null);
  const [fullName, setFullName] = useState("");
  const [institution, setInstitution] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [faceDialogOpen, setFaceDialogOpen] = useState(false);
  const [capturingFace, setCapturingFace] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (data) {
        setProfile({ ...data, role: roleData?.role || 'student' });
        setFullName(data.full_name);
        setInstitution(data.institution);
      }
    };

    fetchProfile();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Validate inputs
      const validation = profileSchema.safeParse({ 
        fullName: fullName.trim(), 
        institution: institution.trim() 
      });
      
      if (!validation.success) {
        toast({
          title: "Validation Error",
          description: validation.error.errors[0].message,
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: validation.data.fullName,
          institution: validation.data.institution,
        })
        .eq('id', session.user.id);

      if (error) throw error;

      toast({
        title: "Profile updated",
        description: "Your profile has been successfully updated.",
      });

      navigate(profile?.role === 'teacher' ? '/teacher/dashboard' : '/student/dashboard');
    } catch (error: any) {
      toast({
        title: "Update failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    navigate(profile?.role === 'teacher' ? '/teacher/dashboard' : '/student/dashboard');
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Invalid file",
        description: "Please upload an image file",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Please upload an image smaller than 5MB",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      // Delete old avatar if exists
      if (profile?.avatar_url) {
        const oldPath = profile.avatar_url.split('/').pop();
        await supabase.storage.from('avatars').remove([`${session.user.id}/${oldPath}`]);
      }

      // Upload new avatar
      const fileExt = file.name.split('.').pop();
      const filePath = `${session.user.id}/avatar.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      // Update profile
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', session.user.id);

      if (updateError) throw updateError;

      setProfile({ ...profile, avatar_url: publicUrl });
      
      toast({
        title: "Profile picture updated",
        description: "Your profile picture has been successfully updated.",
      });
    } catch (error: any) {
      toast({
        title: "Upload failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const startFaceCapture = async () => {
    try {
      await initializeFaceDetector();
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: 640, height: 480 } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCapturingFace(true);
        detectFaceLoop();
      }
    } catch (error: any) {
      toast({
        title: "Camera access denied",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const detectFaceLoop = async () => {
    if (!videoRef.current || !capturingFace) return;
    
    try {
      const face = await detectFace(videoRef.current);
      setFaceDetected(!!face);
    } catch (error) {
      console.error('Face detection error:', error);
    }
    
    if (capturingFace) {
      requestAnimationFrame(detectFaceLoop);
    }
  };

  const stopFaceCapture = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCapturingFace(false);
    setFaceDetected(false);
  };

  const captureFace = async () => {
    if (!videoRef.current || !faceDetected) {
      toast({
        title: "No face detected",
        description: "Please position your face in the frame",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      // Capture face image
      const faceImageData = await captureFaceImage(videoRef.current);
      
      // Convert base64 to blob
      const response = await fetch(faceImageData);
      const blob = await response.blob();

      // Delete old face image if exists
      if (profile?.face_image_url) {
        const oldPath = profile.face_image_url.split('/').slice(-2).join('/');
        await supabase.storage.from('face-images').remove([oldPath]);
      }

      // Upload to face-images bucket
      const filePath = `${session.user.id}/face.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('face-images')
        .upload(filePath, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      // Get the URL (private bucket, so we store the path)
      const faceImageUrl = `${session.user.id}/face.jpg`;

      // Update profile with face image URL
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ face_image_url: faceImageUrl })
        .eq('id', session.user.id);

      if (updateError) throw updateError;

      setProfile({ ...profile, face_image_url: faceImageUrl });
      stopFaceCapture();
      setFaceDialogOpen(false);
      
      toast({
        title: "Face registered",
        description: "Your face has been successfully registered for attendance verification.",
      });
    } catch (error: any) {
      toast({
        title: "Face capture failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    return () => {
      stopFaceCapture();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <header className="bg-card shadow-soft">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={handleBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold">Profile Settings</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Card className="shadow-medium">
          <CardHeader>
            <CardTitle>Edit Profile</CardTitle>
            <CardDescription>
              Update your personal information
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSave}>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-6">
                <Avatar className="h-24 w-24">
                  <AvatarImage src={profile?.avatar_url} alt={fullName} />
                  <AvatarFallback className="text-2xl">
                    {fullName.split(' ').map(n => n[0]).join('').toUpperCase() || '?'}
                  </AvatarFallback>
                </Avatar>
                <div className="space-y-2">
                  <Label>Profile Picture</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <Camera className="mr-2 h-4 w-4" />
                    {uploading ? "Uploading..." : "Change Picture"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    JPG, PNG or WEBP. Max 5MB.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={profile?.email || ""}
                  disabled
                />
                <p className="text-xs text-muted-foreground">
                  Email cannot be changed
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="institution">Institution</Label>
                <Input
                  id="institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Input
                  id="role"
                  value={profile?.role || ""}
                  disabled
                />
                <p className="text-xs text-muted-foreground">
                  Role cannot be changed
                </p>
              </div>

              {profile?.role === 'student' && (
                <div className="space-y-2">
                  <Label>Face Recognition</Label>
                  <div className="flex items-center gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setFaceDialogOpen(true)}
                    >
                      <ScanFace className="mr-2 h-4 w-4" />
                      {profile?.face_image_url ? "Update Face" : "Register Face"}
                    </Button>
                    {profile?.face_image_url && (
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-green-500"></span>
                        Face registered
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Register your face for attendance verification
                  </p>
                </div>
              )}

              <Button 
                type="submit" 
                className="w-full"
                disabled={loading}
              >
                <Save className="mr-2 h-4 w-4" />
                Save Changes
              </Button>
            </CardContent>
          </form>
        </Card>

        <Dialog open={faceDialogOpen} onOpenChange={(open) => {
          setFaceDialogOpen(open);
          if (!open) stopFaceCapture();
        }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Register Your Face</DialogTitle>
              <DialogDescription>
                Position your face in the frame and click capture when ready
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {faceDetected && (
                  <div className="absolute inset-0 border-4 border-green-500 rounded-lg animate-pulse" />
                )}
                {capturingFace && !faceDetected && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-sm text-muted-foreground bg-background/80 px-4 py-2 rounded">
                      Position your face in the frame
                    </p>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {!capturingFace ? (
                  <Button onClick={startFaceCapture} className="flex-1">
                    <Camera className="mr-2 h-4 w-4" />
                    Start Camera
                  </Button>
                ) : (
                  <>
                    <Button 
                      onClick={captureFace} 
                      disabled={!faceDetected || uploading}
                      className="flex-1"
                    >
                      <ScanFace className="mr-2 h-4 w-4" />
                      {uploading ? "Capturing..." : "Capture Face"}
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={stopFaceCapture}
                      disabled={uploading}
                    >
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
};

export default Profile;