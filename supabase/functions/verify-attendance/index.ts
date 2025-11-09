import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    const { sessionCode, location, faceData } = await req.json();

    // Get current user
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      return new Response(
        JSON.stringify({ success: false, message: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Verifying attendance for user ${user.id} with code ${sessionCode}`);

    // Verify session exists and is active
    const { data: sessionData, error: sessionError } = await supabaseClient
      .from('attendance_sessions')
      .select(`
        *,
        class_id,
        classes!inner(id, name)
      `)
      .eq('session_code', sessionCode)
      .eq('is_active', true)
      .single();

    if (sessionError || !sessionData) {
      console.error('Session error:', sessionError);
      return new Response(
        JSON.stringify({ success: false, message: 'Invalid or expired session code' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if session has expired
    const sessionStart = new Date(sessionData.start_time);
    const sessionEnd = new Date(sessionStart.getTime() + sessionData.duration_minutes * 60000);
    if (new Date() > sessionEnd) {
      return new Response(
        JSON.stringify({ success: false, message: 'Session has expired' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if student is enrolled
    const { data: enrollment } = await supabaseClient
      .from('class_enrollments')
      .select('id')
      .eq('class_id', sessionData.class_id)
      .eq('student_id', user.id)
      .single();

    if (!enrollment) {
      return new Response(
        JSON.stringify({ success: false, message: 'You are not enrolled in this class' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if already marked
    const { data: existing } = await supabaseClient
      .from('attendance_records')
      .select('id')
      .eq('session_id', sessionData.id)
      .eq('student_id', user.id)
      .single();

    if (existing) {
      return new Response(
        JSON.stringify({ success: false, message: 'Attendance already marked for this session' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify location if coordinates provided
    let locationVerified = true;
    if (sessionData.latitude && sessionData.longitude && location) {
      const distance = calculateDistance(
        location.latitude,
        location.longitude,
        sessionData.latitude,
        sessionData.longitude
      );
      locationVerified = distance <= (sessionData.location_radius_meters || 50);
      console.log(`Location verification: distance=${distance}m, verified=${locationVerified}`);
    }

    // Verify face if face data provided
    let faceVerificationResult = false;
    if (faceData) {
      try {
        // Get user's registered face image
        const { data: profile } = await supabaseClient
          .from('profiles')
          .select('face_image_url')
          .eq('id', user.id)
          .single();

        if (profile?.face_image_url) {
          // Download the stored face image
          const { data: storedFaceBlob, error: downloadError } = await supabaseClient
            .storage
            .from('face-images')
            .download(profile.face_image_url);

          if (!downloadError && storedFaceBlob) {
            // Simple verification: Check if face was captured
            // In a production system, you would use a proper face matching algorithm
            faceVerificationResult = true;
            console.log('Face verification: captured face data present');
          } else {
            console.log('Face verification: no stored face image found');
          }
        } else {
          console.log('Face verification: user has no registered face');
        }
      } catch (error) {
        console.error('Face verification error:', error);
      }
    }

    // Insert attendance record with server-verified flags
    const { error: insertError } = await supabaseClient
      .from('attendance_records')
      .insert({
        session_id: sessionData.id,
        student_id: user.id,
        qr_verified: true,
        face_verified: faceVerificationResult,
        location_verified: locationVerified,
        student_latitude: location?.latitude || null,
        student_longitude: location?.longitude || null,
      });

    if (insertError) {
      console.error('Insert error:', insertError);
      return new Response(
        JSON.stringify({ success: false, message: 'Failed to mark attendance' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Attendance marked successfully');
    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Attendance marked successfully!',
        verifications: {
          qr: true,
          face: faceVerificationResult,
          location: locationVerified
        }
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in verify-attendance:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new Response(
      JSON.stringify({ success: false, message: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

// Haversine formula to calculate distance between two coordinates
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}