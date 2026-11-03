REVOKE ALL ON public.course_instructors FROM anon;
REVOKE ALL ON public.student_feedback FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_course_instructor(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_course_instructor(uuid) FROM PUBLIC;