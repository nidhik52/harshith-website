import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, act } from "@testing-library/react";

const weddingState = {
  currentUser: { uid: "admin", role: "admin", name: "Admin" },
  viewMode: "guest",
  setViewMode: vi.fn(),
  logout: vi.fn(),
  weddingDetails: { couple: "Harshith & Nidhi" },
  activeMobileTab: "home",
  setActiveMobileTab: vi.fn(),
  adminTab: "overview",
  events: [],
  updateWeddingDetails: vi.fn(),
  setEvents: vi.fn(),
  setAdminTab: vi.fn()
};

vi.mock("../context/WeddingContext", () => ({ useWedding: () => weddingState }));
vi.mock("./admin/FinanceTracker", () => ({ FinanceTracker: () => <div>finance</div> }));
vi.mock("./admin/DataMigrationPanel", () => ({ DataMigrationPanel: () => <div>migration panel</div> }));

import { OurLoveStory } from "./sections/OurLoveStory";
import { HorizontalScroller } from "./HorizontalScroller";
import { Navbar } from "./Navbar";
import { MobileBottomNav } from "./MobileBottomNav";
import { AdminDashboard } from "./admin/AdminDashboard";

beforeEach(() => {
  window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollBy = vi.fn();
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

describe("Our love story", () => {
  it("starts collapsed with Read more and expands / collapses each story", () => {
    render(<OurLoveStory />);
    const buttons = screen.getAllByRole("button", { name: /read more/i });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveAttribute("aria-expanded", "false");
    // Collapsed: a single clamped paragraph, later paragraphs not rendered separately.
    const story = document.getElementById("harshith-story");
    expect(story.querySelector(".story-body .line-clamp-4")).not.toBeNull();
    expect(story.querySelectorAll(".story-body p")).toHaveLength(1);

    fireEvent.click(buttons[0]);
    expect(screen.getByRole("button", { name: /read less of how i met your mother/i })).toHaveAttribute("aria-expanded", "true");
    expect(story.querySelector(".story-body .line-clamp-4")).toBeNull();
    expect(story.querySelectorAll(".story-body p").length).toBeGreaterThan(5);
    // The other story is independent.
    expect(screen.getByRole("button", { name: /read more of the things we remember/i })).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: /read less of how i met your mother/i }));
    expect(screen.getAllByRole("button", { name: /read more/i })).toHaveLength(2);
  });
});

describe("HorizontalScroller", () => {
  const setup = (scrollLeft = 0) => {
    render(
      <HorizontalScroller label="Test rail">
        <div>Card A</div>
        <div>Card B</div>
      </HorizontalScroller>
    );
    const track = screen.getByRole("region", { name: "Test rail" });
    Object.defineProperty(track, "scrollWidth", { configurable: true, value: 1200 });
    Object.defineProperty(track, "clientWidth", { configurable: true, value: 400 });
    track.scrollLeft = scrollLeft;
    act(() => {
      fireEvent.scroll(track);
    });
    return track;
  };

  it("is a focusable, labelled region with arrow controls that respect the edges", () => {
    const track = setup(0);
    expect(track).toHaveAttribute("tabindex", "0");
    const left = screen.getByRole("button", { name: /scroll test rail left/i });
    const right = screen.getByRole("button", { name: /scroll test rail right/i });
    expect(left).toBeDisabled();
    expect(right).toBeEnabled();
    fireEvent.click(right);
    expect(track.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number) }));
    expect(track.scrollBy.mock.calls[0][0].left).toBeGreaterThan(0);
  });

  it("disables the right arrow at the end and supports keyboard arrows", () => {
    const track = setup(800);
    expect(screen.getByRole("button", { name: /scroll test rail right/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /scroll test rail left/i })).toBeEnabled();
    fireEvent.keyDown(track, { key: "ArrowLeft" });
    expect(track.scrollBy.mock.calls.at(-1)[0].left).toBeLessThan(0);
  });
});

describe("RSVP removal", () => {
  it("guest navigation has no RSVP entry", () => {
    render(<Navbar onOpenInviteCard={() => {}} />);
    expect(screen.queryByText(/rsvp/i)).toBeNull();
    render(<MobileBottomNav />);
    const nav = screen.getByRole("navigation", { name: /mobile section navigation/i });
    expect(within(nav).queryByText(/rsvp/i)).toBeNull();
    expect(within(nav).getByText("Memories")).toBeInTheDocument();
    expect(within(nav).getByText("Explore")).toBeInTheDocument();
  });

  it("admin dashboard has no RSVP tab or section, and offers Data & Migration", () => {
    render(<AdminDashboard onOpenInviteCard={() => {}} />);
    expect(screen.queryByText(/rsvp/i)).toBeNull();
    expect(screen.getByText(/Data & Migration/)).toBeInTheDocument();
  });

  it("the RSVP components no longer exist", async () => {
    const modules = import.meta.glob("./**/*Rsvp*.jsx");
    expect(Object.keys(modules)).toEqual([]);
  });
});
