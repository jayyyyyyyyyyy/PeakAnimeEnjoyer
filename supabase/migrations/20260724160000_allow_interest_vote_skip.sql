alter table public.interest_votes
  drop constraint if exists interest_votes_score_check;

alter table public.interest_votes
  add constraint interest_votes_score_check
  check (score between 0 and 10);