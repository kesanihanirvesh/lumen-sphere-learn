import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface InstructorRow {
  user_id: string;
  full_name: string;
  email: string | null;
  course: string | null;
  is_active: boolean;
}

const emptyForm = { fullName: '', email: '', password: '', course: '' };

export default function InstructorManager() {
  const [rows, setRows] = useState<InstructorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<InstructorRow | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', email: '', course: '' });
  const [deleteRow, setDeleteRow] = useState<InstructorRow | null>(null);

  const fetchInstructors = useCallback(async () => {
    setLoading(true);
    try {
      const [profilesRes, instructorsRes] = await Promise.all([
        supabase.from('profiles').select('user_id, full_name, role, is_active').eq('role', 'instructor'),
        supabase.from('instructors').select('user_id, full_name, email, course'),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      const instructorInfo = new Map((instructorsRes.data || []).map((i: any) => [i.user_id, i]));
      setRows((profilesRes.data || []).map((p: any) => ({
        user_id: p.user_id,
        full_name: p.full_name,
        email: instructorInfo.get(p.user_id)?.email || null,
        course: instructorInfo.get(p.user_id)?.course || null,
        is_active: p.is_active !== false,
      })));
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load instructors');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchInstructors(); }, [fetchInstructors]);

  const addInstructor = async () => {
    if (!form.fullName.trim() || !form.email.trim() || form.password.length < 8) {
      toast.error('Name, a valid email and a password of at least 8 characters are required');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke('admin-manage-users', {
        body: {
          action: 'create',
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          role: 'instructor',
        },
      });
      if (error) throw error;
      toast.success('Instructor account created');
      setAddOpen(false);
      setForm(emptyForm);
      fetchInstructors();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to create instructor');
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editForm.fullName.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      const results: { error: { message: string } | null }[] = [];
      const profileRes = await supabase
        .from('profiles')
        .update({ full_name: editForm.fullName.trim() })
        .eq('user_id', editing.user_id);
      results.push(profileRes);
      if (editForm.email.trim() || editForm.course.trim()) {
        const instructorRes = await supabase
          .from('instructors')
          .update({
            ...(editForm.email.trim() ? { email: editForm.email.trim() } : {}),
            ...(editForm.course.trim() ? { course: editForm.course.trim() } : {}),
          })
          .eq('user_id', editing.user_id);
        results.push(instructorRes);
      }
      const firstError = results.find((r) => r.error)?.error;
      if (firstError) throw firstError;
      toast.success('Instructor updated');
      setEditing(null);
      fetchInstructors();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to update instructor');
    } finally {
      setSaving(false);
    }
  };

  const setActive = async (row: InstructorRow, active: boolean) => {
    try {
      const { error } = await supabase.functions.invoke('admin-manage-users', {
        body: { action: 'set_active', userId: row.user_id, active },
      });
      if (error) throw error;
      toast.success(active ? 'Instructor activated' : 'Instructor deactivated');
      fetchInstructors();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to change account status');
    }
  };

  const deleteInstructor = async () => {
    if (!deleteRow) return;
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke('admin-manage-users', {
        body: { action: 'delete', userId: deleteRow.user_id },
      });
      if (error) throw error;
      toast.success('Instructor account deleted');
      setDeleteRow(null);
      fetchInstructors();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to delete instructor');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Loading instructors…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Instructors</h2>
        <Button onClick={() => { setForm(emptyForm); setAddOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />Add Instructor
        </Button>
      </div>

      <div className="grid gap-3">
        {rows.map((r) => (
          <Card key={r.user_id}>
            <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{r.full_name}</h3>
                  <Badge variant={r.is_active ? 'default' : 'secondary'}>
                    {r.is_active ? 'Active' : 'Deactivated'}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">{r.email || 'No email on file'}</p>
                {r.course && <p className="text-xs text-muted-foreground">Course: {r.course}</p>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setActive(r, !r.is_active)}>
                  <Power className="h-4 w-4 mr-1" />{r.is_active ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(r);
                    setEditForm({ fullName: r.full_name, email: r.email || '', course: r.course || '' });
                  }}
                >
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => setDeleteRow(r)}>
                  <Trash2 className="h-4 w-4 mr-1" />Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {rows.length === 0 && (
          <div className="text-center py-10 text-muted-foreground">No instructors yet. Add your first instructor.</div>
        )}
      </div>

      {/* Add instructor */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Instructor</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Full Name</Label>
              <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Instructor name" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="instructor@school.edu" />
            </div>
            <div>
              <Label>Temporary Password</Label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="At least 8 characters"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={addInstructor} disabled={saving}>{saving ? 'Creating…' : 'Create Account'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit instructor */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Instructor</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Full Name</Label>
              <Input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            </div>
            <div>
              <Label>Course</Label>
              <Input value={editForm.course} onChange={(e) => setEditForm({ ...editForm, course: e.target.value })} placeholder="Assigned course" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteRow} onOpenChange={(o) => !o && setDeleteRow(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this instructor?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the instructor's account and removes them from their courses. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteInstructor} className="bg-destructive text-destructive-foreground">
              Delete Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
