DROP POLICY IF EXISTS "Allow delete for all" ON public.assignments;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.assignments;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.assignments;

CREATE POLICY "Course members and staff can view assignments"
ON public.assignments FOR SELECT TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR public.is_course_instructor(course_id)
  OR EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.course_id = assignments.course_id
      AND e.student_id = (SELECT auth.uid())
  )
);

CREATE POLICY "Course staff can add assignments"
ON public.assignments FOR INSERT TO authenticated
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR public.is_course_instructor(course_id)
);

CREATE POLICY "Course staff can delete assignments"
ON public.assignments FOR DELETE TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR public.is_course_instructor(course_id)
);

DROP POLICY IF EXISTS "Enable read access for all users" ON public.student;
CREATE POLICY "Authorized users can view student records"
ON public.student FOR SELECT TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR (course_id IS NOT NULL AND public.is_course_instructor(course_id))
  OR (
    email IS NOT NULL
    AND lower(email) = lower((SELECT auth.jwt() ->> 'email'))
  )
);

DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Enable read access for all users" ON public.instructors;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.instructors;
CREATE POLICY "Instructors can view their own record"
ON public.instructors FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Instructors can add their own record"
ON public.instructors FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Allow all authenticated users to delete post_assignment" ON public.post_assignment;
DROP POLICY IF EXISTS "Allow all authenticated users to update post_assignment" ON public.post_assignment;
DROP POLICY IF EXISTS "Allow insert for all users" ON public.post_assignment;
DROP POLICY IF EXISTS "Allow select for all users" ON public.post_assignment;
CREATE POLICY "Enrolled students and course staff can view post assessments"
ON public.post_assignment FOR SELECT TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = post_assignment.topic_id
      AND (
        public.is_course_instructor(cm.course_id)
        OR EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.course_id = cm.course_id
            AND e.student_id = (SELECT auth.uid())
        )
      )
  )
);
CREATE POLICY "Course staff can add post assessments"
ON public.post_assignment FOR INSERT TO authenticated
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = post_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);
CREATE POLICY "Course staff can update post assessments"
ON public.post_assignment FOR UPDATE TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = post_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
)
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = post_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);
CREATE POLICY "Course staff can delete post assessments"
ON public.post_assignment FOR DELETE TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = post_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);

DROP POLICY IF EXISTS "Allow all authenticated users to delete pre_assignment" ON public.pre_assignment;
DROP POLICY IF EXISTS "Allow all authenticated users to update pre_assignment" ON public.pre_assignment;
DROP POLICY IF EXISTS "Allow insert for all users" ON public.pre_assignment;
DROP POLICY IF EXISTS "Allow select for all users" ON public.pre_assignment;
CREATE POLICY "Enrolled students and course staff can view pre assessments"
ON public.pre_assignment FOR SELECT TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = pre_assignment.topic_id
      AND (
        public.is_course_instructor(cm.course_id)
        OR EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.course_id = cm.course_id
            AND e.student_id = (SELECT auth.uid())
        )
      )
  )
);
CREATE POLICY "Course staff can add pre assessments"
ON public.pre_assignment FOR INSERT TO authenticated
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = pre_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);
CREATE POLICY "Course staff can update pre assessments"
ON public.pre_assignment FOR UPDATE TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = pre_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
)
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = pre_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);
CREATE POLICY "Course staff can delete pre assessments"
ON public.pre_assignment FOR DELETE TO authenticated
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = pre_assignment.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);

DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.url;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.url;
CREATE POLICY "Public active course links and authorized staff can view links"
ON public.url FOR SELECT TO public
USING (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_modules cm
    JOIN public.courses c ON c.id = cm.course_id
    WHERE cm.id = url.module_id
      AND (
        c.is_active = true
        OR public.is_course_instructor(c.id)
        OR EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.course_id = c.id
            AND e.student_id = (SELECT auth.uid())
        )
      )
  )
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    JOIN public.courses c ON c.id = cm.course_id
    WHERE ct.id = url.topic_id
      AND (
        c.is_active = true
        OR public.is_course_instructor(c.id)
        OR EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.course_id = c.id
            AND e.student_id = (SELECT auth.uid())
        )
      )
  )
);
CREATE POLICY "Course staff can add links"
ON public.url FOR INSERT TO authenticated
WITH CHECK (
  public.get_current_user_role() = 'admin'
  OR EXISTS (
    SELECT 1
    FROM public.course_modules cm
    WHERE cm.id = url.module_id
      AND public.is_course_instructor(cm.course_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.course_topics ct
    JOIN public.course_modules cm ON cm.id = ct.module_id
    WHERE ct.id = url.topic_id
      AND public.is_course_instructor(cm.course_id)
  )
);