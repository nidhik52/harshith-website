import React, { useRef, useState } from "react";
import { Lock, LockOpen, Pause, Volume2 } from "lucide-react";

const storyParagraphs = [
  "Kids, if you ask your grandparents, they’ll tell you the story of how Nidhi and I met begins with a classic, time-tested institution: the Indian arranged marriage setup. Specifically, a profile forwarded by a relative from my dad’s side—because as it turned out, your mom and I were already very distantly related.",
  "Usually, those biodata PDFs read like a cross between a tax form and a LinkedIn resume. Wait for it... ours was different. The moment I opened Nidhi’s profile, two things jumped off the page: her relentless drive to keep leveling up by pursuing her M.Tech, and her deep love for music. Ambitious and artistic? I hadn’t even met her yet, and I was already a fan.",
  "Now, every great love story needs a legendary first date. Ours... was a logistical disaster. I picked Silaa for our very first meeting. Big mistake. Huge. Picture two people trying to discuss life goals, core values, and future expectations while screaming over pleasant yet loud Kannada music. We salvaged the evening by walking over to a nearby theatre to catch a live drama. Watching how completely absorbed she was in the play, I was genuinely impressed. We barely got to talk, but a spark had officially been lit.",
  "What followed was the “Slow Burn” era: intermittent phone calls and the occasional WhatsApp text. Brief, polite, limited. Yet somehow, in the quiet spaces between those messages, I found myself falling for her a little more each day. I knew I needed a rematch—a real date where we could actually hear each other speak.",
  "So, I put on my best planner hat and curated The Ultimate Day. Act I: couple’s pizza-making to test our teamwork under cheesy, flour-covered pressure. Spoiler: we passed. Act II: a movie at the theatre. Act III: a quiet, romantic dinner to seal the deal.",
  "It was a flawless plan. Until right before Act III, when the universe threw us a curveball: Nidhi suddenly fell ill. Romantic candlelit dinner? Cancelled. Immediately. In that moment, the carefully curated itinerary went out the window, and real life took over. I parked and abandoned my two-wheeler right there in Koramangala, hailed a cab, and made sure she got safely back to her PG to rest. Only after I knew she was okay did I cab all the way back to Koramangala to rescue my bike and make the long late-night ride back home to Whitefield.",
  "Funny how things work, isn’t it? The date didn’t go according to plan at all, yet it gave us everything we needed. Seeing how safe, happy, and comfortable she felt with me through the chaos—and realizing how effortlessly natural it felt to take care of her—locked it in for me. That late night riding back to Whitefield, I knew she wasn’t just a choice; she was the choice.",
  "After that night, the floodgates opened. The brief texts turned into endless, effortless conversations. Before long, we were recording our very first couple’s video together—guitar strumming, voices blending, finally making the music we couldn’t hear over on our first date.",
  "Soon, a little thing like geography couldn’t keep us apart. I started racking up miles, flying back and forth from Mumbai to Bengaluru just to steal a few hours with her. Every boarding pass, every cab ride through Bengaluru traffic, and every strum of the guitar gave me absolute clarity.",
  "And that, everyone, is how a distant relative’s text, a loud restaurant, a half-eaten pizza, and a stranded bike in Koramangala led me straight to the love of my life. And kids, that is how I met your mother."
];

const nidhiStoryParagraphs = [
  "I remember him as a shy, rather practical person, with an inclination towards theatre and music. He seemed serious about most things. He also informed me, quite confidently, that he was a great cook. A claim I would eventually have to investigate.",
  "In the beginning, our conversations were hardly the stuff of great romance.",
  "\"Hey, had dinner?\"",
  "That was pretty much the opening line. Sometimes I wondered if we were getting to know each other or simply conducting a daily food survey.",
  "But somewhere along the way, these little check-ins became phone calls. The calls became longer, stretching into an hour or sometimes more. We went from exchanging polite updates to having an endless supply of things to talk about. It was a rather gradual transformation, almost too ordinary to notice while it was happening.",
  "Then there were the little things.",
  "Once, he told me he wanted to match my pace while eating because I'm a slow eater. I found that rather sweet. Not everyone is willing to adjust their lunch schedule to accommodate someone else's relationship with food.",
  "There were the journeys between Mumbai and Bengaluru, the weekends that seemed to pass rather quickly, and the inevitable business of saying goodbye and looking forward to the next visit.",
  "I suppose familiarity is built through these things. Not necessarily through grand declarations or dramatic moments, but through repetition. Through remembering small details, sharing songs, laughing over ordinary things and slowly becoming part of each other's everyday routines.",
  "Looking back, I find that it is often the smallest memories that stay. A familiar voice on the phone. An unexpected joke. Someone remembering that you take your time with dinner.",
  "Perhaps there is no single way to describe how two people become a part of each other's lives. Sometimes it happens quietly, almost without announcement.",
  "And somewhere between all those conversations, journeys and little moments, we found ourselves here."
];

// Shows roughly the first four lines of a story with a Read more / Read less toggle.
const CollapsibleStory = ({ id, eyebrow, eyebrowClass, title, titleClass, paragraphs, accentClass }) => {
  const [expanded, setExpanded] = useState(false);
  const contentId = `${id}-content`;

  const toggle = () => {
    const wasExpanded = expanded;
    setExpanded(!expanded);
    if (wasExpanded) {
      // Bring the story heading back into view after collapsing a long story.
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  };

  return (
    <div id={id} className="max-w-4xl mx-auto space-y-5 text-sm sm:text-base text-slate-200/90 leading-8 scroll-mt-40">
      {eyebrow && <p className={`text-xs uppercase tracking-[0.3em] ${eyebrowClass}`}>{eyebrow}</p>}
      <h3 className={`font-playfair text-2xl sm:text-3xl ${titleClass}`}>{title}</h3>
      <div id={contentId} className={`story-body ${expanded ? "is-expanded" : "is-collapsed"}`}>
        {expanded ? (
          <div className="space-y-5 story-unfurl">
            {paragraphs.map((paragraph, index) => (
              <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
            ))}
          </div>
        ) : (
          <p className="line-clamp-4">{paragraphs.join(" ")}</p>
        )}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        aria-controls={contentId}
        aria-label={`${expanded ? "Read less" : "Read more"} of ${title}`}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold tracking-wide transition-colors ${accentClass}`}
      >
        <span className="alohomora-icon" aria-hidden="true">
          {expanded ? <LockOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        </span>
        {expanded ? "Read less" : "Read more"}
      </button>
    </div>
  );
};

export const OurLoveStory = () => {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState("");

  const toggleStoryAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    try {
      await audio.play();
      setAudioError("");
    } catch {
      setAudioError("The story audio could not be played. Please try again.");
    }
  };

  return (
    <section id="love-story" className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
      <div className="text-center max-w-2xl mx-auto">
        <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-white tracking-wide">Our love story</h2>
        <p className="text-xs uppercase tracking-[0.3em] text-amber-300 mt-2">Harshith’s story</p>
        <div className="w-16 h-0.5 bg-[#D4AF37] mx-auto mt-2 opacity-70" />
        <button
          type="button"
          onClick={toggleStoryAudio}
          aria-label={isPlaying ? "Pause our story" : "Listen to our story"}
          className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-slate-900/80 px-5 py-2.5 text-sm font-semibold text-amber-200 shadow-lg transition-colors hover:bg-slate-800 hover:text-white"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{isPlaying ? "Pause our story" : "Listen to our story"}</span>
        </button>
        <audio
          ref={audioRef}
          src="/our-love-story.mp3"
          preload="none"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => setAudioError("The story audio could not be loaded.")}
        />
        {audioError && <p role="alert" className="mt-2 text-xs text-red-300">{audioError}</p>}
      </div>
      <article className="rounded-3xl p-6 sm:p-10 lg:p-12 bg-gradient-to-br from-slate-950 via-[#0F4C81]/20 to-slate-950 border border-[#D4AF37]/30 shadow-2xl">
        <CollapsibleStory
          id="harshith-story"
          title="How I met your mother"
          titleClass="text-amber-200"
          paragraphs={storyParagraphs}
          accentClass="border-amber-400/50 bg-slate-900/80 text-amber-200 hover:bg-slate-800 hover:text-white"
        />
      </article>
      <article className="rounded-3xl p-6 sm:p-10 lg:p-12 bg-gradient-to-br from-slate-950 via-[#2E6F40]/20 to-slate-950 border border-emerald-400/30 shadow-2xl">
        <CollapsibleStory
          id="nidhi-story"
          eyebrow="Nidhi’s story"
          eyebrowClass="text-emerald-300"
          title="The Things We Remember"
          titleClass="text-emerald-200"
          paragraphs={nidhiStoryParagraphs}
          accentClass="border-emerald-400/50 bg-slate-900/80 text-emerald-200 hover:bg-slate-800 hover:text-white"
        />
      </article>
    </section>
  );
};
