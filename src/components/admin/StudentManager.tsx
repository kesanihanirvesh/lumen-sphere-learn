import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Search, UserPlus, UserMinus, BarChart3 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

interface StudentRow {
  user_id: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
  courses: { id: string; title: string }[];
}

interface CourseOpt { id: string; title: string }

export default function StudentManager() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({ fullName: '', email: '', password: '' });
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [editName, setEditName] = useState('');
  const [enrollTarget, setEnrollTarget] = useState<StudentRow | null>(null);
  const [enrollCourse, setEnrollCourse] = useState('');
  const [unenrollTarget, setUnenrollTarget] = useState<StudentRow | null>(null);
  const [unenrollCourse, setUnenrollCourse] = useState('');
  const [deleteRow, setDeleteRow] = useState<StudentRow | null>(null);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const [profilesRes, coursesRes, enrollRes] = await Promise.all([
        supabase.from('profiles').select('user_id, full_name, role, is_active, created_at').eq('role', 'student').order('full_name'),
        supabase.from('courses').select('id, title').order('title'),
        supabase.from('enrollments').select('course_id, student_id'),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      if (coursesRes.error) throw coursesRes.error;
      if (enrollRes.error) throw enrollRes.error;

      const courseById = new Map((coursesRes.data || []).map((c: any) => [c.id, c]));
      setRows((profilesRes.data || []).map((p: any) => ({
        user_id: p.user_id,
        full_name: p.full_name,
        is_active: p.is_active !== false,
        created_at: p.created_at,
        courses: (enrollRes.data || [])
          .filter((e: any) => e.student_id === p.user_id)
          .map((e: any) => courseById.get(e.course_id))
          .filter(Boolean),
      })));
      setCourses(coursesRes.data || []);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load students');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);

  const addStudent = async () => {
    if (!addForm.fullName.trim() || !addForm.email.trim() || addForm.password.length < 8) {
      toast.error('Name, a valid email and a password of at least 8 characters are required');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke('admin-manage-users', {
        body: {
          action: 'create',
          email: addForm.email.trim(),
          password: addForm.password,
          fullName: addForm.fullName.trim(),
          role: 'student',
        },
      });
      if (error) throw error;
      toast.success('Student account created');
      setAddOpen(false);
      setAddForm({ fullName: '', email: '', password: '' });
      fetchStudents();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to create student');
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editName.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('profiles').update({ full_name: editName.trim() }).eq('user_id', editing.user_id);
      if (error) throw error;
      toast.success('Student updated');
      setEditing(null);
      fetchStudents();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to update student');
    } finally {
      setSaving(false);
    }
  };

  const enrollStudent = async () => {
    if (!enrollTarget || !enrollCourse) { toast.error('Select a course'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('enrollments').insert({
        course_id: enrollCourse,
        student_id: enrollTarget.user_id,
      });
      if (error) {
        toast.error(error.code === '23505' ? 'Student is already enrolled in that course' : 'Failed to enroll student');
        return;
      }
      toast.success('Student enrolled');
      setEnrollTarget(null);
      setEnrollCourse('');
      fetchStudents();
    } finally {
      setSaving(false);
    }
  };

  const removeStudentFromCourse = async () => {
    if (!unenrollTarget || !unenrollCourse) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('enrollments')
        .delete().eq('course_id', unenrollCourse).eq('student_id', unenrollTarget.user_id);
      if (error) throw error;
      toast.success('Student removed from course (account kept)');
      setUnenrollTarget(null);
      setUnenrollCourse('');
      fetchStudents();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to remove student');
    } finally {
      setSaving(false);
    }
  };

  const deleteStudent = async () => {
    if (!deleteRow) return;
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke('admin-manage-users', {
        body: { action: 'delete', userId: deleteRow.user_id },
      });
      if (error) throw error;
      toast.success('Student account deleted');
      setDeleteRow(null);
      fetchStudents();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to delete student');
    } finally {
      setSaving(false);
    }
  };

  const filtered = rows.filter((r) =>
    r.full_name.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="py-12 text-center text-muted-foreground">Loading students…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-lg font-semibold">Students</h2>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8 w-56"
              placeholder="Search students…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button onClick={() => { setAddForm({ fullName: '', email: '', password: '' }); setAddOpen(true); }}>
            <Plus className="h-4 w-4 mr-2" />Add Student
          </Button>
        </div>
      </div>

      <div className="grid gap-3">
        {filtered.map((r) => (
          <Card key={r.user_id}>
            <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{r.full_name}</h3>
                  <Badge variant={r.is_active ? 'default' : 'secondary'}>
                    {r.is_active ? 'Active' : 'Deactivated'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Joined {new Date(r.created_at).toLocaleDateString()}
                </p>
                <div className="flex flex-wrap gap-1">
                  {r.courses.length === 0 && (
                    <span className="text-xs text-muted-foreground">Not enrolled in any course</span>
                  )}
                  {r.courses.map((c) => (
                    <Badge key={c.id} variant="outline">{c.title}</Badge>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/progress/${r.user_id}`}>
                  <Button size="sm" variant="outline"><BarChart3 className="h-4 w-4 mr-1" />Progress</Button>
                </Link>
                <Button size="sm" variant="outline" onClick={() => { setEnrollTarget(r); setEnrollCourse(''); }}>
                  <UserPlus className="h-4 w-4 mr-1" />Enroll
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setUnenrollTarget(r); setUnenrollCourse(''); }}>
                  <UserMinus className="h-4 w-4 mr-1" />Remove from Course
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setEditing(r); setEditName(r.full_name); }}>
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => setDeleteRow(r)}>
                  <Trash2 className="h-4 w-4 mr-1" />Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {filtered.length === 0 && (
          <div className="text-center py-10 text-muted-foreground">
            {search ? 'No students match your search.' : 'No students yet. Add your first student.'}
          </div>
        )}
      </div>

      {/* Add student */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Student</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Full Name</Label>
              <Input value={addForm.fullName} onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })} placeholder="Student name" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={addForm.email} onChange={(e) => setAddForm({ ...addForm, email: e.target.value })} placeholder="student@school.edu" />
            </div>
            <div>
              <Label>Temporary Password</Label>
              <Input
                type="password"
                value={addForm.password}
                onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                placeholder="At least 8 characters"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={addStudent} disabled={saving}>{saving ? 'Creating…' : 'Create Account'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit student */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Student</DialogTitle></DialogHeader>
          <div>
            <Label>Full Name</Label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enroll in course */}
      <Dialog open={!!enrollTarget} onOpenChange={(o) => !o && setEnrollTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Enroll {enrollTarget?.full_name} in a course</DialogTitle></DialogHeader>
          <div>
            <Label>Course</Label>
            <Select value={enrollCourse} onValueChange={setEnrollCourse}>
              <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
              <SelectContent>
                {courses
                  .filter((c) => !enrollTarget?.courses.some((ec) => ec.id === c.id))
                  .map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnrollTarget(null)}>Cancel</Button>
            <Button onClick={enrollStudent} disabled={saving || !enrollCourse}>Enroll</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove from course */}
      <Dialog open={!!unenrollTarget} onOpenChange={(o) => !o && setUnenrollTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {unenrollTarget?.full_name} from a course</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">The student's account is kept — only course access is removed.</p>
          <div>
            <Label>Course</Label>
            <Select value={unenrollCourse} onValueChange={setUnenrollCourse}>
              <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
              <SelectContent>
                {(unenrollTarget?.courses || []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUnenrollTarget(null)}>Cancel</Button>
            <Button onClick={removeStudentFromCourse} disabled={saving || !unenrollCourse}>Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteRow} onOpenChange={(o) => !o && setDeleteRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this student?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the student's account and all their progress. To keep the account but remove course access, use "Remove from Course" instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteStudent} className="bg-destructive text-destructive-foreground">
              Delete Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
