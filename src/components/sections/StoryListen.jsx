import React, { useEffect, useRef, useState } from "react";
import { Pause, Volume2 } from "lucide-react";
import { track } from "../../services/telemetry";

const PLAY_EVENT = "wedding-story-play";

/**
 * A "Listen" button that plays one story's narration. Starting one story
 * pauses any other story that is playing.
 */
export const StoryListen = ({ storyId, title, src, buttonClass = "" }) => {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onOther = (e) => {
      if (e.detail !== storyId) audioRef.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, onOther);
    return () => window.removeEventListener(PLAY_EVENT, onOther);
  }, [storyId]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: storyId }));
    try {
      await audio.play();
      track("story_listen", { story: storyId });
      setError("");
    } catch {
      setError("The story audio could not be played. Please try again.");
    }
  };

  const label = playing ? "Pause" : started ? "Resume" : "Listen";

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={playing}
        aria-label={`${label}: ${title}`}
        className={`story-listen inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold tracking-wide transition-colors ${buttonClass}`}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        {label}
        <span className={`story-listen-wave ${playing ? "is-playing" : ""}`} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </button>
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setStarted(false);
        }}
        onError={() => setError("The story audio could not be loaded.")}
      />
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
};
