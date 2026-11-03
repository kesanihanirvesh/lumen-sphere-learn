-- =============================================================
-- 1. course_instructors: assign instructors to courses
-- =============================================================
CREATE TABLE IF NOT EXISTS public.course_instructors (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  instructor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, instructor_id)
);

CREATE TRIGGER update_course_instructors_updated_at BEFORE UPDATE ON public.course_instructors
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_instructors TO authenticated;
GRANT ALL ON public.course_instructors TO service_role;
ALTER TABLE public.course_instructors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage course instructor assignments"
  ON public.course_instructors FOR ALL TO authenticated
  USING (public.get_current_user_role() = 'admin')
  WITH CHECK (public.get_current_user_role() = 'admin');

CREATE POLICY "Instructors view their own assignments"
  ON public.course_instructors FOR SELECT TO authenticated
  USING (auth.uid() = instructor_id);

-- =============================================================
-- 2. student_feedback: feedback on students from admin/instructor
-- =============================================================
CREATE TABLE IF NOT EXISTS public.student_feedback (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feedback text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.student_feedback TO authenticated;
GRANT ALL ON public.student_feedback TO service_role;
ALTER TABLE public.student_feedback ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_course_instructor(_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_current_user_role() = 'admin'
     OR EXISTS (
       SELECT 1 FROM public.course_instructors ci
       WHERE ci.course_id = _course_id AND ci.instructor_id = auth.uid()
     )
     OR EXISTS (
       SELECT 1 FROM public.courses c
       WHERE c.id = _course_id AND c.instructor_id = auth.uid()
     )
$$;

GRANT EXECUTE ON FUNCTION public.is_course_instructor(uuid) TO authenticated;

CREATE POLICY "Students view feedback about themselves"
  ON public.student_feedback FOR SELECT TO authenticated
  USING (auth.uid() = student_id);

CREATE POLICY "Staff view feedback for their students"
  ON public.student_feedback FOR SELECT TO authenticated
  USING (
    public.get_current_user_role() = 'admin'
    OR auth.uid() = author_id
    OR EXISTS (
      SELECT 1
      FROM public.courses c
      WHERE (c.id = student_feedback.course_id AND public.is_course_instructor(c.id))
    )
  );

CREATE POLICY "Staff write feedback for their students"
  ON public.student_feedback FOR INSERT TO authenticated
  WITH CHECK (
    public.get_current_user_role() = 'admin'
    OR auth.uid() = author_id
    OR EXISTS (
      SELECT 1
      FROM public.courses c
      WHERE (c.id = student_feedback.course_id AND public.is_course_instructor(c.id))
    )
  );

-- =============================================================
-- 3. profiles.is_active (activate/deactivate accounts)
-- =============================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- =============================================================
-- 4. Helper: is the caller an admin or an instructor of a course
-- =============================================================
CREATE OR REPLACE FUNCTION public.is_course_instructor(_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_current_user_role() = 'admin'
     OR EXISTS (
       SELECT 1 FROM public.course_instructors ci
       WHERE ci.course_id = _course_id AND ci.instructor_id = auth.uid()
     )
     OR EXISTS (
       SELECT 1 FROM public.courses c
       WHERE c.id = _course_id AND c.instructor_id = auth.uid()
     )
$$;

-- =============================================================
-- 5. Strengthen access rules on existing tables
-- =============================================================

-- profiles: admins manage everything; instructors may view students
GRANT UPDATE, DELETE ON public.profiles TO authenticated;
CREATE POLICY "Admins can manage all profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (public.get_current_user_role() = 'admin')
  WITH CHECK (public.get_current_user_role() = 'admin');

CREATE POLICY "Instructors can view student profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.get_current_user_role() = 'instructor');

-- enrollments: admins full control; instructors manage their courses' enrollments
GRANT UPDATE, DELETE ON public.enrollments TO authenticated;
CREATE POLICY "Admins can manage all enrollments"
  ON public.enrollments FOR ALL TO authenticated
  USING (public.get_current_user_role() = 'admin')
  WITH CHECK (public.get_current_user_role() = 'admin');

CREATE POLICY "Instructors can enroll students in their courses"
  ON public.enrollments FOR INSERT TO authenticated
  WITH CHECK (public.is_course_instructor(course_id));

CREATE POLICY "Instructors can update enrollments in their courses"
  ON public.enrollments FOR UPDATE TO authenticated
  USING (public.is_course_instructor(course_id))
  WITH CHECK (public.is_course_instructor(course_id));

CREATE POLICY "Instructors can remove students from their courses"
  ON public.enrollments FOR DELETE TO authenticated
  USING (public.is_course_instructor(course_id));

-- instructors table: admins manage
GRANT UPDATE, DELETE ON public.instructors TO authenticated;
CREATE POLICY "Admins can manage instructors"
  ON public.instructors FOR ALL TO authenticated
  USING (public.get_current_user_role() = 'admin')
  WITH CHECK (public.get_current_user_role() = 'admin');

-- student roster table: admins manage
GRANT UPDATE, DELETE ON public."student" TO authenticated;
CREATE POLICY "Admins can manage student roster"
  ON public."student" FOR ALL TO authenticated
  USING (public.get_current_user_role() = 'admin')
  WITH CHECK (public.get_current_user_role() = 'admin');

-- group_enrollments: instructors can enroll groups into their courses
GRANT INSERT, DELETE ON public.group_enrollments TO authenticated;
CREATE POLICY "Instructors can enroll groups in their courses"
  ON public.group_enrollments FOR INSERT TO authenticated
  WITH CHECK (public.is_course_instructor(course_id));

CREATE POLICY "Instructors can unenroll groups from their courses"
  ON public.group_enrollments FOR DELETE TO authenticated
  USING (public.is_course_instructor(course_id));

-- student_groups: creators (instructors) can manage their own groups
GRANT UPDATE, DELETE ON public.student_groups TO authenticated;
CREATE POLICY "Group creators can manage their groups"
  ON public.student_groups FOR UPDATE TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Group creators can delete their groups"
  ON public.student_groups FOR DELETE TO authenticated
  USING (created_by = auth.uid());

-- student_progress: instructors can view and update progress in their courses
GRANT UPDATE ON public.student_progress TO authenticated;
CREATE POLICY "Instructors can view progress in their courses"
  ON public.student_progress FOR SELECT TO authenticated
  USING (public.is_course_instructor(course_id));

CREATE POLICY "Instructors can update progress in their courses"
  ON public.student_progress FOR UPDATE TO authenticated
  USING (public.is_course_instructor(course_id))
  WITH CHECK (public.is_course_instructor(course_id));

-- adaptive_recommendations: staff can create recommendations
GRANT INSERT ON public.adaptive_recommendations TO authenticated;
CREATE POLICY "Staff can create recommendations"
  ON public.adaptive_recommendations FOR INSERT TO authenticated
  WITH CHECK (
    public.get_current_user_role() = 'admin'
    OR (topic_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.course_topics t
      JOIN public.course_modules m ON m.id = t.module_id
      WHERE t.id = adaptive_recommendations.topic_id AND public.is_course_instructor(m.course_id)
    ))
  );

-- courses: assigned instructors can manage too
DROP POLICY IF EXISTS "Instructors can manage their courses" ON public.courses;
CREATE POLICY "Instructors can manage their courses"
  ON public.courses FOR ALL TO authenticated
  USING (
    auth.uid() = instructor_id
    OR EXISTS (
      SELECT 1 FROM public.course_instructors ci
      WHERE ci.course_id = courses.id AND ci.instructor_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = instructor_id
    OR public.get_current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.course_instructors ci
      WHERE ci.course_id = courses.id AND ci.instructor_id = auth.uid()
    )
  );

-- =============================================================
-- 6. Prevent duplicate records
-- =============================================================
DELETE FROM public.enrollments e
  USING public.enrollments d
  WHERE e.course_id = d.course_id AND e.student_id = d.student_id AND e.id > d.id;

CREATE UNIQUE INDEX IF NOT EXISTS enrollments_course_student_uniq
  ON public.enrollments (course_id, student_id);

DELETE FROM public.group_memberships g
  USING public.group_memberships d
  WHERE g.group_id = d.group_id AND g.student_id = d.student_id AND g.id > d.id;

CREATE UNIQUE INDEX IF NOT EXISTS group_memberships_group_student_uniq
  ON public.group_memberships (group_id, student_id);

DELETE FROM public.group_enrollments g
  USING public.group_enrollments d
  WHERE g.group_id = d.group_id AND g.course_id = d.course_id AND g.id > d.id;

CREATE UNIQUE INDEX IF NOT EXISTS group_enrollments_group_course_uniq
  ON public.group_enrollments (group_id, course_id);