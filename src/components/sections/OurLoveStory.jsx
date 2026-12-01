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
  "When I first spoke to Harshith, I thought he was shy, practical and interested in theatre and music. He also claimed to be a great cook. As it turns out, he wasn't exaggerating.",
  "Our conversations began with “Hey, had dinner?” I did most of the talking; he stuck to dinner enquiries. Was he quiet or on a limited conversational data plan? He needed time to warm up. These days, getting him to stop talking might require a separate negotiation.",
  "He was the first to say he loved me, surprising from someone so reserved. His love language, he said, was being there for the people he loves. Mine is words of affirmation. He shows up; I like hearing about it too. Fortunately, he's now generous with declarations of love. He's on an unlimited plan; I prefer smaller instalments. Different subscription models, same service provider.",
  "Harshith is a planner who likes organising things and thinking ahead. His early dates were thoughtfully planned. He also loves movies; missing one is apparently not an option, and he'll fit it into the schedule. Do plans revolve around the day or movie timings?",
  "He can turn a food conversation into a detailed explanation of its chemical composition. One minute we're discussing dinner; the next, I'm wondering if I've enrolled in a chemistry lecture. That's what happens when a good cook is also a chemistry enthusiast.",
  "Then there are the gifts. He sends flowers, remembers little things I mention and surprises me. The ukulele was one such gift: knowing how much I love music, he gave me one. It showed me he pays attention. Apparently, he listens even when I'm not making a formal announcement.",
  "We're not identical. Our tastes, choices and spending habits differ. As colleagues, we'd approach a project differently and need meetings to reach consensus. Yet we meet in the middle. He's accommodating and rarely says no to the little things I ask for. Sometimes teamwork means letting the other person have their way.",
  "One of my favourite things he's said is that he wants to match my pace while eating because I'm a slow eater. It stayed with me. Perhaps that's what I appreciate most: the little ways he makes room for me. No rushing, no keeping score, just enjoying the meal together.",
  "I can't pinpoint when he went from someone I was getting to know to someone familiar. Somewhere between conversations, flowers, movie plans, food science lectures and declarations of love, he became a fixture in my everyday life. He was simply part of the routine.",
  "So here we are: the once-shy gentleman is now expressive, occasionally overconfident, movie-loving and enthusiastic about food chemistry. He can back up his claims in the kitchen. Amid our differences, we've found a rhythm that works.",
  "There are movies to catch, conversations to have, meals to enjoy and, judging by his enthusiasm, more food science lectures to attend. I suppose this is what I've signed up for. And honestly, I wouldn't have it any other way."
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
          title="My Side of the Story"
          titleClass="text-emerald-200"
          paragraphs={nidhiStoryParagraphs}
          accentClass="border-emerald-400/50 bg-slate-900/80 text-emerald-200 hover:bg-slate-800 hover:text-white"
        />
      </article>
    </section>
  );
};
