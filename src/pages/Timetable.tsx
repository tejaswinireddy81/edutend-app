import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Calendar, Clock, MapPin, Plus, Trash2, ArrowLeft } from 'lucide-react';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TimetableEntry {
  id: string;
  class_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  location: string;
  classes: { name: string; subject: string };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const timetableSchema = z.object({
  class_id: z.string().min(1, 'Please select a class'),
  day_of_week: z.string(),
  start_time: z.string().min(1, 'Start time is required'),
  end_time: z.string().min(1, 'End time is required'),
  location: z.string().trim().min(1, 'Location is required').max(100, 'Location must be less than 100 characters'),
}).refine((data) => {
  if (data.start_time && data.end_time) {
    return data.end_time > data.start_time;
  }
  return true;
}, {
  message: 'End time must be after start time',
  path: ['end_time'],
});

const Timetable = () => {
  const navigate = useNavigate();
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [isTeacher, setIsTeacher] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    class_id: '',
    day_of_week: '1',
    start_time: '',
    end_time: '',
    location: '',
  });

  useEffect(() => {
    checkAuthAndLoadData();
  }, []);

  const checkAuthAndLoadData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/login');
        return;
      }

      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      const isTeacherRole = roleData?.role === 'teacher';
      setIsTeacher(isTeacherRole);

      if (isTeacherRole) {
        await loadTeacherData(user.id);
      } else {
        await loadStudentData(user.id);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      toast.error('Failed to load timetable');
    } finally {
      setLoading(false);
    }
  };

  const loadTeacherData = async (userId: string) => {
    const { data: classesData } = await supabase
      .from('classes')
      .select('*')
      .eq('teacher_id', userId);

    setClasses(classesData || []);

    const { data: timetableData } = await supabase
      .from('timetables')
      .select('*, classes(name, subject)')
      .in('class_id', classesData?.map(c => c.id) || []);

    setTimetable(timetableData || []);
  };

  const loadStudentData = async (userId: string) => {
    const { data: enrollments } = await supabase
      .from('class_enrollments')
      .select('class_id')
      .eq('student_id', userId);

    const classIds = enrollments?.map(e => e.class_id) || [];

    const { data: timetableData } = await supabase
      .from('timetables')
      .select('*, classes(name, subject)')
      .in('class_id', classIds);

    setTimetable(timetableData || []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      // Validate form data
      const validation = timetableSchema.safeParse(formData);
      
      if (!validation.success) {
        const errors = validation.error.errors;
        toast.error(errors[0].message);
        return;
      }

      const { error } = await supabase.from('timetables').insert([
        {
          ...formData,
          day_of_week: parseInt(formData.day_of_week),
        },
      ]);

      if (error) throw error;

      toast.success('Timetable entry added successfully');
      setIsDialogOpen(false);
      setFormData({
        class_id: '',
        day_of_week: '1',
        start_time: '',
        end_time: '',
        location: '',
      });
      checkAuthAndLoadData();
    } catch (error) {
      console.error('Error adding timetable entry:', error);
      toast.error('Failed to add timetable entry');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase.from('timetables').delete().eq('id', id);
      if (error) throw error;
      toast.success('Timetable entry deleted');
      checkAuthAndLoadData();
    } catch (error) {
      console.error('Error deleting entry:', error);
      toast.error('Failed to delete entry');
    }
  };

  const groupedByDay = DAYS.map((day, index) => ({
    day,
    entries: timetable.filter(t => t.day_of_week === index),
  }));

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate(isTeacher ? '/teacher/dashboard' : '/student/dashboard')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-3xl font-bold">Timetable</h1>
        </div>
        {isTeacher && (
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add Entry
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Timetable Entry</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Class</Label>
                  <Select
                    value={formData.class_id}
                    onValueChange={(value) =>
                      setFormData({ ...formData, class_id: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} - {c.subject}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Day</Label>
                  <Select
                    value={formData.day_of_week}
                    onValueChange={(value) =>
                      setFormData({ ...formData, day_of_week: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS.map((day, index) => (
                        <SelectItem key={index} value={index.toString()}>
                          {day}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Start Time</Label>
                  <Input
                    type="time"
                    value={formData.start_time}
                    onChange={(e) =>
                      setFormData({ ...formData, start_time: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>End Time</Label>
                  <Input
                    type="time"
                    value={formData.end_time}
                    onChange={(e) =>
                      setFormData({ ...formData, end_time: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Location</Label>
                  <Input
                    value={formData.location}
                    onChange={(e) =>
                      setFormData({ ...formData, location: e.target.value })
                    }
                    placeholder="Room number or building"
                    required
                  />
                </div>
                <Button type="submit" className="w-full">
                  Add Entry
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="space-y-4">
        {groupedByDay.map(({ day, entries }) => (
          <Card key={day} className="p-4">
            <h2 className="text-xl font-semibold mb-3 flex items-center">
              <Calendar className="mr-2 h-5 w-5" />
              {day}
            </h2>
            {entries.length === 0 ? (
              <p className="text-muted-foreground text-sm">No classes scheduled</p>
            ) : (
              <div className="space-y-2">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex justify-between items-start p-3 bg-muted rounded-lg"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">
                        {entry.classes.name} - {entry.classes.subject}
                      </p>
                      <p className="text-sm text-muted-foreground flex items-center">
                        <Clock className="mr-1 h-3 w-3" />
                        {entry.start_time} - {entry.end_time}
                      </p>
                      {entry.location && (
                        <p className="text-sm text-muted-foreground flex items-center">
                          <MapPin className="mr-1 h-3 w-3" />
                          {entry.location}
                        </p>
                      )}
                    </div>
                    {isTeacher && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(entry.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Timetable;