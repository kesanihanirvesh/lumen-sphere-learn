-- Course deletion was blocked by legacy tables that reference courses without cascade
ALTER TABLE public.student DROP CONSTRAINT student_course_id_fkey;
ALTER TABLE public.student ADD CONSTRAINT student_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

ALTER TABLE public.assignments DROP CONSTRAINT assignments_course_id_fkey;
ALTER TABLE public.assignments ADD CONSTRAINT assignments_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Keep groups alive when their course is deleted, just unlink them
ALTER TABLE public.student_groups DROP CONSTRAINT student_groups_course_id_fkey;
ALTER TABLE public.student_groups ADD CONSTRAINT student_groups_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE SET NULL;

-- Admins must be able to manage course structure (modules / topics), not just instructors
CREATE POLICY "Admins can manage course modules"
  ON public.course_modules FOR ALL TO authenticated
  USING (get_current_user_role() = 'admin')
  WITH CHECK (get_current_user_role() = 'admin');

CREATE POLICY "Admins can manage course topics"
  ON public.course_topics FOR ALL TO authenticated
  USING (get_current_user_role() = 'admin')
  WITH CHECK (get_current_user_role() = 'admin');

CREATE POLICY "Admins can manage course topics for their modules"
  ON public.course_topics FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
      JOIN public.courses c ON c.id = cm.course_id
      WHERE cm.id = course_topics.module_id AND get_current_user_role() = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.course_modules cm
      JOIN public.courses c ON c.id = cm.course_id
      WHERE cm.id = course_topics.module_id AND get_current_user_role() = 'admin'
    )
  );