-- Trigger functions never need to be callable through the API.
revoke execute on function
  public.trg_homework_reviewed(), public.trg_homework_submitted(), public.trg_notify_assignment(),
  public.trg_notify_exam_published(), public.trg_problem_created(), public.trg_problem_replied()
from authenticated, anon, public;
