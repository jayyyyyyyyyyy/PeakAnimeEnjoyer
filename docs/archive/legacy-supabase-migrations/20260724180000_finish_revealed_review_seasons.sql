update public.seasons as season
set status = 'FINISHED'
where season.status = 'REVEALED'
  and exists (
    select 1
    from public.final_reviews as review
    where review.season_id = season.id
      and review.revealed = true
  );