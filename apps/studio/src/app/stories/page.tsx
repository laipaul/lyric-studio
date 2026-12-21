import { StoriesList } from "@/components/stories-view";
import { StoryPieces } from "@/components/story-pieces-view";

// The Stories page (top menu, 12 Dec 2026): the story behind every song and EP, sent to the website.
// Above it since 21 Dec 2026: Stories & reflections, the pieces of the website's Stories page (series, Reels, letters).
export default function StoriesPage() {
  return (
    <div className="flex flex-col">
      <div className="mx-auto w-full max-w-5xl px-6 pt-6">
        <StoryPieces />
      </div>
      <StoriesList />
    </div>
  );
}
