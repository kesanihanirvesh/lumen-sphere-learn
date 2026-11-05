import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, Users, BookOpen, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import StudentManager from '@/components/admin/StudentManager';
import InstructorManager from '@/components/admin/InstructorManager';
import CourseManager from '@/components/admin/CourseManager';
import GroupManager from '@/components/admin/GroupManager';

interface Stats {
  totalCourses: number;
  totalStudents: number;
  totalInstructors: number;
  totalGroups: number;
}

export default function AdminDashboard() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('courses');
  const [stats, setStats] = useState<Stats>({
    totalCourses: 0,
    totalStudents: 0,
    totalInstructors: 0,
    totalGroups: 0,
  });

  useEffect(() => {
    if (user && profile?.role === 'admin') {
      (async () => {
        try {
          const [coursesRes, profilesRes, groupsRes] = await Promise.all([
            supabase.from('courses').select('id'),
            supabase.from('profiles').select('role'),
            supabase.from('student_groups').select('id'),
          ]);
          if (coursesRes.error) throw coursesRes.error;
          if (profilesRes.error) throw profilesRes.error;
          if (groupsRes.error) throw groupsRes.error;
          const roles = (profilesRes.data as any[]) || [];
          setStats({
            totalCourses: coursesRes.data?.length || 0,
            totalStudents: roles.filter((r) => r.role === 'student').length,
            totalInstructors: roles.filter((r) => r.role === 'instructor').length,
            totalGroups: groupsRes.data?.length || 0,
          });
        } catch (e: any) {
          console.error(e);
          toast.error('Failed to load dashboard stats');
        }
      })();
    }
  }, [user, profile]);

  if (profile && profile.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
          <p className="text-muted-foreground">
            Manage courses, students, groups, instructors and progress
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => navigate('/create-course')}>
            <Plus className="h-4 w-4 mr-2" />
            Create Course
          </Button>
          <Button onClick={() => navigate('/create-group')} variant="outline">
            <UserPlus className="h-4 w-4 mr-2" />
            Create Group
          </Button>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => setActiveTab('courses')}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalCourses}</div>
            <p className="text-xs text-muted-foreground">Active learning paths</p>
          </CardContent>
        </Card>
        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => setActiveTab('students')}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Students</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalStudents}</div>
            <p className="text-xs text-muted-foreground">Registered learners</p>
          </CardContent>
        </Card>
        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => setActiveTab('instructors')}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Instructors</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalInstructors}</div>
            <p className="text-xs text-muted-foreground">Active educators</p>
          </CardContent>
        </Card>
        <Card
          className="cursor-pointer hover:shadow-lg transition-all"
          onClick={() => setActiveTab('groups')}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Student Groups</CardTitle>
            <UserPlus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalGroups}</div>
            <p className="text-xs text-muted-foreground">Organized cohorts</p>
          </CardContent>
        </Card>
      </div>

      {/* Management tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="courses">Courses</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="groups">Student Groups</TabsTrigger>
          <TabsTrigger value="instructors">Instructors</TabsTrigger>
        </TabsList>

        <TabsContent value="courses">
          <CourseManager />
        </TabsContent>

        <TabsContent value="students">
          <StudentManager />
        </TabsContent>

        <TabsContent value="groups">
          <GroupManager />
        </TabsContent>

        <TabsContent value="instructors">
          <InstructorManager />
        </TabsContent>
      </Tabs>
    </div>
  );
}
