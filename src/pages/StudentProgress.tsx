import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { ArrowLeft, BookOpen, ClipboardList, MessageSquarePlus, Save } from 'lucide-react';

interface ProfileRow {
  user_id: string;
  full_name: string;
  role: string | null;
  is_active: boolean | null;
}

interface EnrollmentRow {
  id: string;
  course_id: string;
  progress: number | null;
  enrolled_at: string | null;
  course?: { id: string; title: string; difficulty_level?: string | null };
}

interface ProgressRow {
  id: string;
  course_id: string;
  topic_id: string | null;
  progress_type: string;
  score: number | null;
  is_completed: boolean | null;
  mastery_level: string | null;
  updated_at: string;
}

interface AttemptRow {
  id: string;
  quiz_id: string;
  score: number | null;
  total_points: number | null;
  status: string | null;
  is_flagged: boolean | null;
  completed_at: string | null;
  quiz?: { title: string } | null;
}

interface FeedbackRow {
  id: string;
  course_id: string | null;
  author_id: string;
  feedback: string;
  created_at: string;
  authorName?: string;
}

const SENTINEL = '00000000-0000-0000-0000-000000000000';

const prettyType = (t: string) => t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default function StudentProgress() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [profileRow, setProfileRow] = useState<ProfileRow | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [progressRows, setProgressRows] = useState<ProgressRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [draft, setDraft] = useState<Record<string, string>>({});
  const [savingProgress, setSavingProgress] = useState<string | null>(null);
  const [fbCourse, setFbCourse] = useState('');
  const [fbText, setFbText] = useState('');
  const [fbSaving, setFbSaving] = useState(false);

  const isStaff = profile?.role === 'admin' || profile?.role === 'instructor';

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const [profileRes, enrollRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('user_id, full_name, role, is_active')
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('enrollments')
          .select('id, course_id, progress, enrolled_at, course:courses!enrollments_course_id_fkey(id, title, difficulty_level)')
          .eq('student_id', userId)
          .order('enrolled_at', { ascending: true }),
      ]);
      if (profileRes.error) throw profileRes.error;
      setProfileRow((profileRes.data as any) || null);
      const enr = ((enrollRes.data as any) || []) as EnrollmentRow[];
      setEnrollments(enr);

      const courseIds = enr.map((e) => e.course_id);
      const safe = courseIds.length ? courseIds : [SENTINEL];

      const [progressRes, attemptsRes] = await Promise.all([
        supabase
          .from('student_progress')
          .select('*')
          .eq('student_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('quiz_attempts')
          .select('id, quiz_id, score, total_points, status, is_flagged, completed_at, quiz:quizzes(title)')
          .eq('student_id', userId)
          .order('started_at', { ascending: false }),
      ]);
      if (progressRes.error) console.error(progressRes.error);
      if (attemptsRes.error) console.error(attemptsRes.error);
      setProgressRows(((progressRes.data as any) || []) as ProgressRow[]);
      setAttempts(((attemptsRes.data as any) || []) as AttemptRow[]);

      if (isStaff) {
        const fbRes = await supabase
          .from('student_feedback')
          .select('*')
          .eq('student_id', userId)
          .order('created_at', { ascending: false });
        if (fbRes.error) {
          console.error(fbRes.error);
          setFeedback([]);
        } else {
          const rows = ((fbRes.data as any) || []) as FeedbackRow[];
          const authorIds = [...new Set(rows.map((r) => r.author_id))];
          const names = new Map<string, string>();
          if (authorIds.length) {
            const { data: aprof } = await supabase
              .from('profiles')
              .select('user_id, full_name')
              .in('user_id', authorIds);
            ((aprof as any) || []).forEach((p: any) => names.set(p.user_id, p.full_name));
          }
          setFeedback(rows.map((r) => ({ ...r, authorName: names.get(r.author_id) || 'Staff' })));
        }
      } else {
        setFeedback([]);
      }
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load student progress');
    } finally {
      setLoading(false);
    }
  }, [userId, isStaff]);

  useEffect(() => { load(); }, [load]);

  const saveCourseProgress = async (enrollmentId: string) => {
    const value = parseInt(draft[enrollmentId] ?? '', 10);
    if (Number.isNaN(value) || value < 0 || value > 100) {
      toast.error('Enter a value between 0 and 100');
      return;
    }
    setSavingProgress(enrollmentId);
    try {
      const { error } = await supabase
        .from('enrollments')
        .update({
          progress: value,
          completed_at: value >= 100 ? new Date().toISOString() : null,
        })
        .eq('id', enrollmentId);
      if (error) throw error;
      toast.success('Course progress updated');
      setDraft((d) => {
        const next = { ...d };
        delete next[enrollmentId];
        return next;
      });
      load();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to update progress');
    } finally {
      setSavingProgress(null);
    }
  };

  const submitFeedback = async () => {
    if (!user || !userId) return;
    if (!fbText.trim()) { toast.error('Write some feedback first'); return; }
    if (!fbCourse) { toast.error('Select the course this feedback is about'); return; }
    setFbSaving(true);
    try {
      const { error } = await supabase.from('student_feedback').insert({
        student_id: userId,
        course_id: fbCourse,
        author_id: user.id,
        feedback: fbText.trim(),
      });
      if (error) throw error;
      toast.success('Feedback saved');
      setFbText('');
      setFbCourse('');
      load();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to save feedback');
    } finally {
      setFbSaving(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-muted-foreground">Loading student progress…</div>;
  }

  if (!profileRow) {
    return (
      <div className="container mx-auto p-6 text-center py-16 text-muted-foreground">
        Student not found.
      </div>
    );
  }

  const courseTitleOf = (courseId: string) =>
    enrollments.find((e) => e.course_id === courseId)?.course?.title || 'Course';

  const completedCount = progressRows.filter((p) => p.is_completed).length;
  const avgScore = attempts.length
    ? Math.round(
        attempts
          .filter((a) => a.score !== null && a.total_points)
          .reduce((sum, a) => sum + ((a.score ?? 0) / (a.total_points || 1)) * 100, 0) /
          Math.max(attempts.filter((a) => a.score !== null && a.total_points).length, 1)
      )
    : null;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" />Back
        </Button>
      </div>

      {/* Student header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-2xl">{profileRow.full_name}</CardTitle>
              <CardDescription className="capitalize">
                {profileRow.role || 'student'} ·{' '}
                {profileRow.is_active === false ? 'Deactivated account' : 'Active account'}
              </CardDescription>
            </div>
            <div className="flex gap-3">
              <Badge variant="outline">{enrollments.length} courses</Badge>
              <Badge variant="outline">{completedCount} completed activities</Badge>
              {avgScore !== null && <Badge variant="outline">Avg quiz score {avgScore}%</Badge>}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Course enrollments with progress */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />Course Progress
          </CardTitle>
          <CardDescription>
            Completion percentage per course{isStaff ? ' — you can adjust progress where needed' : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {enrollments.map((e) => {
            const pct = e.progress ?? 0;
            const done = progressRows.filter((p) => p.course_id === e.course_id && p.is_completed).length;
            return (
              <div key={e.id} className="space-y-2">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="space-y-1">
                    <div className="font-medium">{e.course?.title || 'Course'}</div>
                    <div className="text-xs text-muted-foreground">
                      {done} completed activities
                      {e.course?.difficulty_level ? ` · ${e.course.difficulty_level}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isStaff && (
                      <>
                        <Input
                          className="w-24"
                          type="number"
                          min={0}
                          max={100}
                          placeholder={`${pct}`}
                          value={draft[e.id] ?? ''}
                          onChange={(ev) => setDraft((d) => ({ ...d, [e.id]: ev.target.value }))}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => saveCourseProgress(e.id)}
                          disabled={savingProgress === e.id}
                        >
                          <Save className="h-4 w-4 mr-1" />Save
                        </Button>
                      </>
                    )}
                    <span className="text-sm font-medium w-12 text-right">{pct}%</span>
                  </div>
                </div>
                <Progress value={pct} />
              </div>
            );
          })}
          {enrollments.length === 0 && (
            <div className="text-center py-6 text-muted-foreground">Not enrolled in any course yet.</div>
          )}
        </CardContent>
      </Card>

      {/* Assessments & activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />Quiz &amp; Assessment Results
            </CardTitle>
            <CardDescription>Scores from every recorded attempt</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {attempts.map((a) => {
              const pct = a.total_points ? Math.round(((a.score ?? 0) / a.total_points) * 100) : null;
              return (
                <div key={a.id} className="flex items-center justify-between gap-3 p-3 border rounded-lg flex-wrap">
                  <div>
                    <div className="font-medium text-sm">{a.quiz?.title || 'Quiz'}</div>
                    <div className="text-xs text-muted-foreground">
                      {a.completed_at
                        ? new Date(a.completed_at).toLocaleDateString()
                        : a.status || 'In progress'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.is_flagged && <Badge variant="destructive">Flagged</Badge>}
                    {pct !== null && (
                      <Badge variant={pct >= 70 ? 'default' : 'secondary'}>{pct}%</Badge>
                    )}
                  </div>
                </div>
              );
            })}
            {attempts.length === 0 && (
              <div className="text-center py-6 text-muted-foreground">No quiz attempts recorded yet.</div>
            )}

            {progressRows.length > 0 && (
              <div className="pt-3 space-y-2 border-t">
                <div className="text-sm font-medium">Assessment &amp; activity history</div>
                {progressRows.slice(0, 12).map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {prettyType(p.progress_type)} · {courseTitleOf(p.course_id)}
                    </span>
                    <span className="flex items-center gap-2">
                      {p.score !== null && <span className="font-medium">{p.score}</span>}
                      <Badge variant={p.is_completed ? 'default' : 'secondary'}>
                        {p.is_completed ? 'Completed' : 'Pending'}
                      </Badge>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Feedback */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5" />Instructor Feedback
            </CardTitle>
            <CardDescription>Comments left for this student</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {feedback.map((f) => (
              <div key={f.id} className="p-3 border rounded-lg space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{f.authorName}</span>
                  <span>{new Date(f.created_at).toLocaleDateString()}</span>
                </div>
                <p className="text-sm">{f.feedback}</p>
                <Badge variant="outline" className="text-xs">
                  {courseTitleOf(f.course_id || '')}
                </Badge>
              </div>
            ))}
            {feedback.length === 0 && (
              <div className="text-center py-6 text-muted-foreground">No feedback yet.</div>
            )}

            {isStaff && (
              <div className="space-y-3 border-t pt-4">
                <Label>New feedback</Label>
                <Select value={fbCourse} onValueChange={setFbCourse}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select course" />
                  </SelectTrigger>
                  <SelectContent>
                    {enrollments.map((e) => (
                      <SelectItem key={e.course_id} value={e.course_id}>
                        {e.course?.title || 'Course'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  placeholder="Write feedback for this student…"
                  value={fbText}
                  onChange={(e) => setFbText(e.target.value)}
                />
                <Button onClick={submitFeedback} disabled={fbSaving}>
                  {fbSaving ? 'Saving…' : 'Save Feedback'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
