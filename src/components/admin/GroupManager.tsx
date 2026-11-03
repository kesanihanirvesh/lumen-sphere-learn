import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Users, Pencil, Trash2, UserPlus, UserMinus, BookOpen } from 'lucide-react';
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

interface Group {
  id: string;
  name: string;
  description: string;
  member_count: number;
  courses: { id: string; title: string }[];
}

interface Profile { id: string; user_id: string; full_name: string }

const emptyForm = { name: '', description: '' };

export default function GroupManager() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteRow, setDeleteRow] = useState<Group | null>(null);
  const [membersTarget, setMembersTarget] = useState<Group | null>(null);
  const [members, setMembers] = useState<{ id: string; user_id: string; full_name: string }[]>([]);
  const [pickStudent, setPickStudent] = useState('');
  const [enrollTarget, setEnrollTarget] = useState<Group | null>(null);
  const [pickCourse, setPickCourse] = useState('');

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    try {
      const [groupsRes, membershipsRes, groupEnrollRes, profilesRes, coursesRes] = await Promise.all([
        supabase.from('student_groups').select('*').order('created_at', { ascending: false }),
        supabase.from('group_memberships').select('id, group_id, student_id'),
        supabase.from('group_enrollments').select('group_id, course_id'),
        supabase.from('profiles').select('id, user_id, full_name').eq('role', 'student'),
        supabase.from('courses').select('id, title').order('title'),
      ]);
      if (groupsRes.error) throw groupsRes.error;
      if (membershipsRes.error) throw membershipsRes.error;
      if (groupEnrollRes.error) throw groupEnrollRes.error;
      if (coursesRes.error) throw coursesRes.error;

      const courseById = new Map((coursesRes.data || []).map((c: any) => [c.id, c]));
      const memberships = membershipsRes.data || [];
      const groupCourses = groupEnrollRes.data || [];

      setGroups((groupsRes.data || []).map((g: any) => ({
        id: g.id,
        name: g.name,
        description: g.description || '',
        member_count: memberships.filter((m: any) => m.group_id === g.id).length,
        courses: groupCourses
          .filter((ge: any) => ge.group_id === g.id)
          .map((ge: any) => courseById.get(ge.course_id))
          .filter(Boolean),
      })));
      setStudents(profilesRes.data || []);
      setCourses(coursesRes.data || []);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load groups');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGroups(); }, [fetchGroups]);

  // Members of the open group
  useEffect(() => {
    if (!membersTarget) { setMembers([]); return; }
    (async () => {
      const { data, error } = await supabase
        .from('group_memberships')
        .select('id, student_id')
        .eq('group_id', membersTarget.id);
      if (error) { toast.error('Failed to load members'); return; }
      const nameOf = new Map(students.map((s) => [s.user_id, s.full_name]));
      setMembers((data || []).map((m: any) => ({
        id: m.id,
        user_id: m.student_id,
        full_name: nameOf.get(m.student_id) || 'Unknown',
      })));
    })();
  }, [membersTarget, students]);

  const saveGroup = async () => {
    if (!form.name.trim()) { toast.error('Group name is required'); return; }
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), description: form.description.trim() || null };
      const res = editingId
        ? await supabase.from('student_groups').update(payload).eq('id', editingId)
        : await supabase.from('student_groups').insert({ ...payload, created_by: user?.id });
      if (res.error) throw res.error;
      toast.success(editingId ? 'Group updated' : 'Group created');
      setFormOpen(false);
      fetchGroups();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to save group');
    } finally {
      setSaving(false);
    }
  };

  const deleteGroup = async () => {
    if (!deleteRow) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('student_groups').delete().eq('id', deleteRow.id);
      if (error) throw error;
      toast.success('Group deleted');
      setDeleteRow(null);
      fetchGroups();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to delete group');
    } finally {
      setSaving(false);
    }
  };

  const addMember = async () => {
    if (!membersTarget || !pickStudent) { toast.error('Select a student'); return; }
    const { error } = await supabase.from('group_memberships').insert({
      group_id: membersTarget.id,
      student_id: pickStudent,
      added_by: user?.id,
    });
    if (error) {
      toast.error(error.code === '23505' ? 'Student is already in this group' : 'Failed to add student');
      return;
    }
    toast.success('Student added to group');
    setPickStudent('');
    setMembersTarget({ ...membersTarget });
  };

  const removeMember = async (studentId: string) => {
    if (!membersTarget) return;
    const { error } = await supabase.from('group_memberships')
      .delete().eq('group_id', membersTarget.id).eq('student_id', studentId);
    if (error) { toast.error('Failed to remove student'); return; }
    toast.success('Student removed from group');
    setMembersTarget({ ...membersTarget });
  };

  const enrollGroupInCourse = async () => {
    if (!enrollTarget || !pickCourse) { toast.error('Select a course'); return; }
    setSaving(true);
    try {
      const { data: memberships, error: mErr } = await supabase
        .from('group_memberships').select('student_id').eq('group_id', enrollTarget.id);
      if (mErr) throw mErr;

      const { error: gErr } = await supabase.from('group_enrollments').insert({
        group_id: enrollTarget.id, course_id: pickCourse, enrolled_by: user?.id,
      });
      if (gErr) {
        toast.error(gErr.code === '23505' ? 'Group is already in that course' : 'Failed to enroll group');
        return;
      }

      const memberIds = (memberships || []).map((m: any) => m.student_id);
      if (memberIds.length) {
        await supabase.from('enrollments').upsert(
          memberIds.map((sid) => ({ course_id: pickCourse, student_id: sid })),
          { onConflict: 'course_id,student_id' }
        );
      }
      toast.success(`Group enrolled (${memberIds.length} students added to the course)`);
      setEnrollTarget(null);
      setPickCourse('');
      fetchGroups();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to enroll group');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Loading groups…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Student Groups</h2>
        <Button onClick={() => { setForm(emptyForm); setEditingId(null); setFormOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />New Group
        </Button>
      </div>

      <div className="grid gap-3">
        {groups.map((g) => (
          <Card key={g.id}>
            <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{g.name}</h3>
                  <Badge variant="outline"><Users className="h-3 w-3 mr-1" />{g.member_count}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{g.description}</p>
                <div className="flex flex-wrap gap-1">
                  {g.courses.length === 0 && <span className="text-xs text-muted-foreground">Not assigned to any course</span>}
                  {g.courses.map((c) => (
                    <Badge key={c.id} variant="outline"><BookOpen className="h-3 w-3 mr-1" />{c.title}</Badge>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { setMembersTarget(g); setPickStudent(''); }}>
                  <Users className="h-4 w-4 mr-1" />Members
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setEnrollTarget(g); setPickCourse(''); }}>
                  <BookOpen className="h-4 w-4 mr-1" />Assign to Course
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => { setForm({ name: g.name, description: g.description }); setEditingId(g.id); setFormOpen(true); }}
                >
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => setDeleteRow(g)}>
                  <Trash2 className="h-4 w-4 mr-1" />Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {groups.length === 0 && (
          <div className="text-center py-10 text-muted-foreground">No groups yet. Create your first group.</div>
        )}
      </div>

      {/* Create / edit group */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? 'Edit Group' : 'New Group'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Group Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Group name" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={saveGroup} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Members */}
      <Dialog open={!!membersTarget} onOpenChange={(o) => !o && setMembersTarget(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Members — {membersTarget?.name}</DialogTitle></DialogHeader>
          <div className="flex gap-2">
            <Select value={pickStudent} onValueChange={setPickStudent}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Add student" /></SelectTrigger>
              <SelectContent>
                {students
                  .filter((s) => !members.some((m) => m.user_id === s.user_id))
                  .map((s) => <SelectItem key={s.user_id} value={s.user_id}>{s.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button onClick={addMember}><UserPlus className="h-4 w-4 mr-1" />Add</Button>
          </div>
          <div className="space-y-1">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between border rounded p-2 text-sm">
                <span>{m.full_name}</span>
                <Button size="sm" variant="outline" onClick={() => removeMember(m.user_id)}>
                  <UserMinus className="h-3 w-3" />
                </Button>
              </div>
            ))}
            {members.length === 0 && <div className="text-sm text-muted-foreground py-2">No members yet.</div>}
          </div>
        </DialogContent>
      </Dialog>

      {/* Assign group to course */}
      <Dialog open={!!enrollTarget} onOpenChange={(o) => !o && setEnrollTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign {enrollTarget?.name} to a course</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Every member of the group is added to the course.
          </p>
          <div>
            <Label>Course</Label>
            <Select value={pickCourse} onValueChange={setPickCourse}>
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
            <Button onClick={enrollGroupInCourse} disabled={saving || !pickCourse}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteRow} onOpenChange={(o) => !o && setDeleteRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this group?</AlertDialogTitle>
            <AlertDialogDescription>
              The group is removed but student accounts and course enrollments are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteGroup} className="bg-destructive text-destructive-foreground">
              Delete Group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
