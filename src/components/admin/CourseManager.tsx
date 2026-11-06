import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Plus, Users, BookOpen, Pencil, Trash2, UserPlus, UserMinus, Settings2, Layers } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty_level: string;
  is_active: boolean;
  instructor_id: string;
  enrollment_count?: number;
  assigned_instructors?: { user_id: string; full_name: string }[];
}

interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

interface Group {
  id: string;
  name: string;
}

interface EnrollmentRow {
  id: string;
  student_id: string;
  full_name: string;
}

const emptyForm = { title: '', description: '', category: '', difficulty_level: 'Beginner', instructor_id: '' };

export default function CourseManager() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [instructors, setInstructors] = useState<Profile[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [peopleCourse, setPeopleCourse] = useState<Course | null>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<EnrollmentRow[]>([]);
  const [enrolledGroups, setEnrolledGroups] = useState<{ id: string; name: string }[]>([]);
  const [assignedInstructors, setAssignedInstructors] = useState<Profile[]>([]);
  const [pickStudent, setPickStudent] = useState('');
  const [pickGroup, setPickGroup] = useState('');
  const [pickInstructor, setPickInstructor] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [coursesRes, profilesRes, groupsRes] = await Promise.all([
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, user_id, full_name, role, is_active'),
        supabase.from('student_groups').select('id, name').order('name'),
      ]);
      if (coursesRes.error) throw coursesRes.error;
      if (profilesRes.error) throw profilesRes.error;
      if (groupsRes.error) throw groupsRes.error;

      const courseList = coursesRes.data || [];
      const courseIds = courseList.map((c) => c.id);

      const [countsRes, assignsRes] = await Promise.all([
        supabase.from('enrollments').select('course_id, student_id').in('course_id', courseIds.length ? courseIds : ['00000000-0000-0000-0000-000000000000']),
        supabase.from('course_instructors').select('course_id, instructor_id').in('course_id', courseIds.length ? courseIds : ['00000000-0000-0000-0000-000000000000']),
      ]);
      const counts = countsRes.data || [];
      const assigns = assignsRes.data || [];
      const profiles = profilesRes.data || [];
      const profileByUser = new Map(profiles.map((p) => [p.user_id, p]));

      setCourses(courseList.map((c) => ({
        ...c,
        enrollment_count: counts.filter((e: any) => e.course_id === c.id).length,
        assigned_instructors: assigns
          .filter((a: any) => a.course_id === c.id)
          .map((a: any) => {
            const p = profileByUser.get(a.instructor_id);
            return { user_id: a.instructor_id, full_name: p?.full_name || 'Unknown' };
          }),
      })));
      setInstructors(profiles.filter((p) => p.role === 'instructor'));
      setStudents(profiles.filter((p) => p.role === 'student'));
      setGroups(groupsRes.data || []);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load courses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Load people for the "Manage People" dialog
  useEffect(() => {
    if (!peopleCourse) return;
    (async () => {
      try {
        const [enrollRes, groupEnrollRes, assignRes] = await Promise.all([
          supabase
            .from('enrollments')
            .select('id, student_id')
            .eq('course_id', peopleCourse.id),
          supabase
            .from('group_enrollments')
            .select('id, group_id')
            .eq('course_id', peopleCourse.id),
          supabase
            .from('course_instructors')
            .select('id, instructor_id')
            .eq('course_id', peopleCourse.id),
        ]);
        if (enrollRes.error) throw enrollRes.error;
        if (groupEnrollRes.error) throw groupEnrollRes.error;
        if (assignRes.error) throw assignRes.error;

        const studentIds = (enrollRes.data || []).map((r: any) => r.student_id);
        const groupIds = (groupEnrollRes.data || []).map((r: any) => r.group_id);
        const instructorIds = (assignRes.data || []).map((r: any) => r.instructor_id);

        const nameOf = new Map(students.map((s) => [s.user_id, s.full_name]));

        setEnrolledStudents(
          studentIds.length
            ? (enrollRes.data || []).map((r: any) => ({
                id: r.id,
                student_id: r.student_id,
                full_name: nameOf.get(r.student_id) || 'Unknown',
              }))
            : []
        );

        if (groupIds.length) {
          const { data: gdata } = await supabase.from('student_groups').select('id, name').in('id', groupIds);
          setEnrolledGroups(gdata || []);
        } else setEnrolledGroups([]);

        if (instructorIds.length) {
          const { data: pdata } = await supabase
            .from('profiles').select('id, user_id, full_name, role, is_active').in('user_id', instructorIds);
          setAssignedInstructors(pdata || []);
        } else setAssignedInstructors([]);
      } catch (e: any) {
        console.error(e);
        toast.error('Failed to load course members');
      }
    })();
  }, [peopleCourse, students]);

  const openCreate = () => { setForm(emptyForm); setEditingId(null); setCreateOpen(true); };
  const openEdit = (c: Course) => {
    setForm({
      title: c.title,
      description: c.description || '',
      category: c.category || '',
      difficulty_level: c.difficulty_level || 'Beginner',
      instructor_id: c.instructor_id,
    });
    setEditingId(c.id);
    setCreateOpen(true);
  };

  const saveCourse = async () => {
    if (!form.title.trim()) { toast.error('Course title is required'); return; }
    if (!editingId && !form.instructor_id) { toast.error('Select a lead instructor'); return; }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category.trim() || null,
        difficulty_level: form.difficulty_level,
        instructor_id: form.instructor_id,
      };
      const res = editingId
        ? await supabase.from('courses').update(payload).eq('id', editingId)
        : await supabase.from('courses').insert(payload);
      if (res.error) throw res.error;
      toast.success(editingId ? 'Course updated' : 'Course created');
      setCreateOpen(false);
      fetchAll();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to save course');
    } finally {
      setSaving(false);
    }
  };

  const deleteCourse = async () => {
    if (!deleteId) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('courses').delete().eq('id', deleteId);
      if (error) throw error;
      toast.success('Course deleted');
      setDeleteId(null);
      fetchAll();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to delete course');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Course, value: boolean) => {
    const { error } = await supabase.from('courses').update({ is_active: value }).eq('id', c.id);
    if (error) { toast.error('Failed to update course'); return; }
    setCourses((prev) => prev.map((x) => (x.id === c.id ? { ...x, is_active: value } : x)));
  };

  const enrollStudent = async () => {
    if (!peopleCourse || !pickStudent) { toast.error('Select a student'); return; }
    const { error } = await supabase.from('enrollments').insert({
      course_id: peopleCourse.id, student_id: pickStudent,
    });
    if (error) {
      toast.error(error.code === '23505' ? 'Student is already enrolled' : 'Failed to enroll student');
      return;
    }
    toast.success('Student enrolled');
    setPickStudent('');
    setPeopleCourse({ ...peopleCourse });
  };

  const removeStudent = async (studentId: string) => {
    if (!peopleCourse) return;
    const { error } = await supabase.from('enrollments')
      .delete().eq('course_id', peopleCourse.id).eq('student_id', studentId);
    if (error) { toast.error('Failed to remove student'); return; }
    toast.success('Student removed from course');
    setPeopleCourse({ ...peopleCourse });
  };

  const enrollGroup = async () => {
    if (!peopleCourse || !pickGroup) { toast.error('Select a group'); return; }
    // Add every member of the group to the course
    const { data: memberships, error: mErr } = await supabase
      .from('group_memberships').select('student_id').eq('group_id', pickGroup);
    if (mErr) { toast.error('Failed to load group members'); return; }

    const { error: gErr } = await supabase.from('group_enrollments').insert({
      group_id: pickGroup, course_id: peopleCourse.id, enrolled_by: user?.id,
    });
    if (gErr) {
      toast.error(gErr.code === '23505' ? 'Group is already in this course' : 'Failed to enroll group');
      return;
    }

    const memberIds = (memberships || []).map((m: any) => m.student_id);
    if (memberIds.length) {
      await supabase.from('enrollments').upsert(
        memberIds.map((sid) => ({ course_id: peopleCourse.id, student_id: sid })),
        { onConflict: 'course_id,student_id' }
      );
    }
    toast.success(`Group enrolled (${memberIds.length} students added)`);
    setPickGroup('');
    setPeopleCourse({ ...peopleCourse });
  };

  const removeGroup = async (groupId: string) => {
    if (!peopleCourse) return;
    const { error } = await supabase.from('group_enrollments')
      .delete().eq('course_id', peopleCourse.id).eq('group_id', groupId);
    if (error) { toast.error('Failed to remove group'); return; }
    toast.success('Group removed from course');
    setPeopleCourse({ ...peopleCourse });
  };

  const assignInstructor = async () => {
    if (!peopleCourse || !pickInstructor) { toast.error('Select an instructor'); return; }
    const { error } = await supabase.from('course_instructors').insert({
      course_id: peopleCourse.id, instructor_id: pickInstructor, assigned_by: user?.id,
    });
    if (error) {
      toast.error(error.code === '23505' ? 'Instructor is already assigned' : 'Failed to assign instructor');
      return;
    }
    toast.success('Instructor assigned to course');
    setPickInstructor('');
    setPeopleCourse({ ...peopleCourse });
  };

  const removeInstructor = async (instructorId: string) => {
    if (!peopleCourse) return;
    const { error } = await supabase.from('course_instructors')
      .delete().eq('course_id', peopleCourse.id).eq('instructor_id', instructorId);
    if (error) { toast.error('Failed to remove instructor'); return; }
    toast.success('Instructor removed from course');
    setPeopleCourse({ ...peopleCourse });
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Loading courses…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Courses</h2>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />New Course</Button>
      </div>

      <div className="grid gap-3">
        {courses.map((c) => (
          <Card key={c.id}>
            <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{c.title}</h3>
                  <Badge variant={c.is_active ? 'default' : 'secondary'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="text-sm text-muted-foreground line-clamp-1">{c.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline"><BookOpen className="h-3 w-3 mr-1" />{c.enrollment_count} students</Badge>
                  <Badge variant="outline"><Users className="h-3 w-3 mr-1" />{(c.assigned_instructors || []).length} instructors</Badge>
                  {c.difficulty_level && <Badge variant="outline">{c.difficulty_level}</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 text-xs mr-1">
                  <Switch checked={c.is_active} onCheckedChange={(v) => toggleActive(c, v)} />
                  <span className="text-muted-foreground">Active</span>
                </div>
                <Button size="sm" variant="outline" onClick={() => navigate(`/courses/${c.id}/modules`)}>
                  <Layers className="h-4 w-4 mr-1" />Modules
                </Button>
                <Button size="sm" variant="outline" onClick={() => setPeopleCourse(c)}>
                  <Settings2 className="h-4 w-4 mr-1" />People
                </Button>
                <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => setDeleteId(c.id)}>
                  <Trash2 className="h-4 w-4 mr-1" />Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {courses.length === 0 && (
          <div className="text-center py-10 text-muted-foreground">No courses yet. Create your first course.</div>
        )}
      </div>

      {/* Create / Edit course */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Course' : 'New Course'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Course title" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Mathematics" />
              </div>
              <div>
                <Label>Difficulty</Label>
                <Select value={form.difficulty_level} onValueChange={(v) => setForm({ ...form, difficulty_level: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Beginner">Beginner</SelectItem>
                    <SelectItem value="Intermediate">Intermediate</SelectItem>
                    <SelectItem value="Advanced">Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Lead Instructor</Label>
              <Select value={form.instructor_id} onValueChange={(v) => setForm({ ...form, instructor_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select instructor" /></SelectTrigger>
                <SelectContent>
                  {instructors.map((i) => (
                    <SelectItem key={i.user_id} value={i.user_id}>{i.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={saveCourse} disabled={saving}>{saving ? 'Saving…' : 'Save Course'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this course?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the course along with its modules, quizzes and enrollments. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteCourse} className="bg-destructive text-destructive-foreground">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Manage people */}
      <Dialog open={!!peopleCourse} onOpenChange={(o) => !o && setPeopleCourse(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage people — {peopleCourse?.title}</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="students">
            <TabsList>
              <TabsTrigger value="students">Students</TabsTrigger>
              <TabsTrigger value="groups">Groups</TabsTrigger>
              <TabsTrigger value="instructors">Instructors</TabsTrigger>
            </TabsList>

            <TabsContent value="students" className="space-y-3">
              <div className="flex gap-2">
                <Select value={pickStudent} onValueChange={setPickStudent}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Add student" /></SelectTrigger>
                  <SelectContent>
                    {students
                      .filter((s) => !enrolledStudents.some((e) => e.student_id === s.user_id))
                      .map((s) => <SelectItem key={s.user_id} value={s.user_id}>{s.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={enrollStudent}><UserPlus className="h-4 w-4 mr-1" />Add</Button>
              </div>
              <div className="space-y-1">
                {enrolledStudents.map((s) => (
                  <div key={s.id} className="flex items-center justify-between border rounded p-2 text-sm">
                    <span>{s.full_name}</span>
                    <Button size="sm" variant="outline" onClick={() => removeStudent(s.student_id)}>
                      <UserMinus className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                {enrolledStudents.length === 0 && <div className="text-sm text-muted-foreground py-2">No students enrolled.</div>}
              </div>
            </TabsContent>

            <TabsContent value="groups" className="space-y-3">
              <div className="flex gap-2">
                <Select value={pickGroup} onValueChange={setPickGroup}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Add group" /></SelectTrigger>
                  <SelectContent>
                    {groups
                      .filter((g) => !enrolledGroups.some((e) => e.id === g.id))
                      .map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={enrollGroup}><UserPlus className="h-4 w-4 mr-1" />Add</Button>
              </div>
              <div className="space-y-1">
                {enrolledGroups.map((g) => (
                  <div key={g.id} className="flex items-center justify-between border rounded p-2 text-sm">
                    <span>{g.name}</span>
                    <Button size="sm" variant="outline" onClick={() => removeGroup(g.id)}>
                      <UserMinus className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                {enrolledGroups.length === 0 && <div className="text-sm text-muted-foreground py-2">No groups enrolled.</div>}
              </div>
            </TabsContent>

            <TabsContent value="instructors" className="space-y-3">
              <div className="flex gap-2">
                <Select value={pickInstructor} onValueChange={setPickInstructor}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Assign instructor" /></SelectTrigger>
                  <SelectContent>
                    {instructors
                      .filter((i) => !assignedInstructors.some((a) => a.user_id === i.user_id))
                      .map((i) => <SelectItem key={i.user_id} value={i.user_id}>{i.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={assignInstructor}><UserPlus className="h-4 w-4 mr-1" />Assign</Button>
              </div>
              <div className="space-y-1">
                {assignedInstructors.map((i) => (
                  <div key={i.id} className="flex items-center justify-between border rounded p-2 text-sm">
                    <span>{i.full_name}</span>
                    <Button size="sm" variant="outline" onClick={() => removeInstructor(i.user_id)}>
                      <UserMinus className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                {assignedInstructors.length === 0 && <div className="text-sm text-muted-foreground py-2">No extra instructors assigned.</div>}
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}
