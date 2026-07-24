update public.final_reviews as review
set revealed = true
from public.seasons as season
where season.id = review.season_id
  and season.status = 'FINISHED'
  and review.revealed = false;