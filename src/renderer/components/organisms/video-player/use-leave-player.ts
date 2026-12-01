import { useLocation, useNavigate } from 'react-router-dom';

/** Where Back goes when the player is the first screen. */
const LIST_ROUTES: Record<string, string> = {
  live: '/live',
  movie: '/movies',
  series: '/series',
  episode: '/series',
};

/** Back and next-episode navigation of the watch route. */
export function useLeavePlayer(contentType: string) {
  const navigate = useNavigate();
  const location = useLocation();
  // Moving to the next episode replaces the entry, so remember how we got here.
  const openedDirectly =
    location.key === 'default' || (location.state as { direct?: boolean } | null)?.direct === true;

  return {
    goBack: () => {
      if (openedDirectly) navigate(LIST_ROUTES[contentType] ?? '/');
      else navigate(-1);
    },
    /** Same rule as the next episode: Back keeps leading where the person came from. */
    playChannel: (channelId: number) => {
      navigate(`/watch/live/${channelId}`, {
        replace: true,
        state: { direct: openedDirectly },
      });
    },
    playEpisode: (episodeId: number) => {
      navigate(`/watch/episode/${episodeId}`, {
        replace: true,
        state: { direct: openedDirectly },
      });
    },
  };
}
