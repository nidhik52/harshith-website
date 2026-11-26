import React, { createContext, useContext, useState, useEffect } from "react";
import {
  WEDDING_DETAILS,
  THEMES_DATA,
  INITIAL_EVENTS,
  INITIAL_GAME_ROUNDS,
  INITIAL_PLAYERS,
  INITIAL_INVITEES,
  INITIAL_FINANCES,
  INITIAL_USERS,
  INITIAL_PHOTOS,
  INITIAL_RSVPS
} from "../data/mockData";
import { broadcastEvent, subscribeToSyncEvents } from "../services/firebase";

const WeddingContext = createContext(null);

const readStoredJSON = (key, fallback, isValid = () => true) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;

    const parsed = JSON.parse(raw);
    if (!isValid(parsed)) {
      console.warn(`Ignoring invalid saved data for "${key}".`);
      return fallback;
    }

    return parsed;
  } catch (error) {
    console.warn(`Unable to read saved data for "${key}".`, error);
    return fallback;
  }
};

const readStoredString = (key, fallback) => {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch (error) {
    console.warn(`Unable to read saved data for "${key}".`, error);
    return fallback;
  }
};

const isStoredObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const writeStoredValue = (key, value) => {
  try {
    const serialized = typeof value === "string" ? value : JSON.stringify(value);
    if (window.localStorage.getItem(key) === serialized) return;
    window.localStorage.setItem(key, serialized);
  } catch (error) {
    console.error(`Unable to save data for "${key}".`, error);
  }
};

const removeStoredValue = (key) => {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    console.error(`Unable to remove saved data for "${key}".`, error);
  }
};

export const WeddingProvider = ({ children }) => {
  const [weddingDetails, setWeddingDetails] = useState(() => {
    const saved = readStoredJSON("wedding_details_v3", WEDDING_DETAILS, isStoredObject);
    return { ...WEDDING_DETAILS, ...saved };
  });

  // Active theme: "coastal" (Ocean Blue / GSB) or "forest" (Forest Green / Dandeli)
  const [activeTheme, setActiveTheme] = useState(() => {
    const saved = readStoredString("wedding_active_theme", "coastal");
    return THEMES_DATA[saved] ? saved : "coastal";
  });

  // Current logged in user: null means needs login
  const [currentUser, setCurrentUser] = useState(() => {
    return readStoredJSON("wedding_current_user", null, (value) => value === null || isStoredObject(value));
  });

  // Registered guest profile for games/passes
  const [registeredUser, setRegisteredUser] = useState(() => {
    return readStoredJSON("wedding_registered_user", null, (value) => value === null || isStoredObject(value));
  });

  // Players list for interactive games
  const [players, setPlayers] = useState(() => {
    return readStoredJSON("wedding_players", INITIAL_PLAYERS, Array.isArray);
  });

  // Game rounds and interactive challenges with QR code
  const [gameRounds, setGameRounds] = useState(() => {
    return readStoredJSON("wedding_game_rounds", INITIAL_GAME_ROUNDS, Array.isArray);
  });

  // Team bonuses (Groom / Coastal vs Bride / Forest)
  const [teamBonuses, setTeamBonuses] = useState(() => {
    return readStoredJSON("wedding_team_bonuses", { groom: 50, bride: 40 }, isStoredObject);
  });

  // Ceremonies and events
  const [events, setEvents] = useState(() => {
    const parsed = readStoredJSON("wedding_events", INITIAL_EVENTS, Array.isArray);
    const mergedDefaults = INITIAL_EVENTS.map(initial => {
      const found = parsed.find(event => event.id === initial.id);
      return found ? { ...initial, ...found } : initial;
    });
    const customEvents = parsed.filter(
      savedEvent => !INITIAL_EVENTS.some(initial => initial.id === savedEvent.id)
    );
    return [...mergedDefaults, ...customEvents];
  });

  // Guest invitees list
  const [invitees, setInvitees] = useState(() => {
    return readStoredJSON("wedding_invitees", INITIAL_INVITEES, Array.isArray);
  });

  // Marriage finances & quotations
  const [finances, setFinances] = useState(() => {
    return readStoredJSON("wedding_finances", INITIAL_FINANCES, Array.isArray);
  });

  // User master credentials
  const [users, setUsers] = useState(() => {
    return readStoredJSON("wedding_users", INITIAL_USERS, Array.isArray);
  });

  // RSVPs
  const [rsvps, setRsvps] = useState(() => {
    return readStoredJSON("wedding_rsvps", INITIAL_RSVPS, Array.isArray);
  });

  // Photos
  const [photos, setPhotos] = useState(() => {
    const parsed = readStoredJSON("wedding_photos", INITIAL_PHOTOS, Array.isArray);
    const mergedDefaults = INITIAL_PHOTOS.map(initial => {
      const found = parsed.find(photo => photo.id === initial.id);
      return found ? { ...initial, ...found } : initial;
    });
    const customPhotos = parsed.filter(
      savedPhoto => !INITIAL_PHOTOS.some(initial => initial.id === savedPhoto.id)
    );
    return [...mergedDefaults, ...customPhotos];
  });

  const setSyncedEvents = (update) => {
    setEvents((previous) => {
      const next = typeof update === "function" ? update(previous) : update;
      writeStoredValue("wedding_events", next);
      broadcastEvent("EVENTS_UPDATED", next);
      return next;
    });
  };

  const setSyncedPhotos = (update) => {
    setPhotos((previous) => {
      const next = typeof update === "function" ? update(previous) : update;
      writeStoredValue("wedding_photos", next);
      broadcastEvent("PHOTOS_UPDATED", next);
      return next;
    });
  };

  // Navigation & View Mode
  const [viewMode, setViewMode] = useState(() => {
    const savedUser = readStoredJSON("wedding_current_user", null);
    return savedUser?.role === "admin" ? "admin" : "guest";
  });

  const [adminTab, setAdminTab] = useState("overview");
  const [activeMobileTab, setActiveMobileTab] = useState("home");
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);

  // Sync to LocalStorage
  useEffect(() => {
    writeStoredValue("wedding_details_v3", weddingDetails);
  }, [weddingDetails]);

  useEffect(() => {
    writeStoredValue("wedding_active_theme", activeTheme);
  }, [activeTheme]);

  useEffect(() => {
    if (currentUser) {
      writeStoredValue("wedding_current_user", currentUser);
    } else {
      removeStoredValue("wedding_current_user");
    }
  }, [currentUser]);

  useEffect(() => {
    if (registeredUser) {
      writeStoredValue("wedding_registered_user", registeredUser);
    } else {
      removeStoredValue("wedding_registered_user");
    }
  }, [registeredUser]);

  useEffect(() => {
    writeStoredValue("wedding_players", players);
    broadcastEvent("PLAYERS_UPDATED", players);
  }, [players]);

  useEffect(() => {
    writeStoredValue("wedding_game_rounds", gameRounds);
    broadcastEvent("ROUNDS_UPDATED", gameRounds);
  }, [gameRounds]);

  useEffect(() => {
    writeStoredValue("wedding_team_bonuses", teamBonuses);
    broadcastEvent("BONUSES_UPDATED", teamBonuses);
  }, [teamBonuses]);

  useEffect(() => {
    writeStoredValue("wedding_events", events);
  }, [events]);

  useEffect(() => {
    writeStoredValue("wedding_invitees", invitees);
  }, [invitees]);

  useEffect(() => {
    writeStoredValue("wedding_finances", finances);
  }, [finances]);

  useEffect(() => {
    writeStoredValue("wedding_users", users);
  }, [users]);

  useEffect(() => {
    writeStoredValue("wedding_rsvps", rsvps);
  }, [rsvps]);

  useEffect(() => {
    writeStoredValue("wedding_photos", photos);
  }, [photos]);

  // Keep the same site's open tabs aligned without echoing storage events back and forth.
  useEffect(() => {
    const handleStorageChange = (event) => {
      if (!event.key) return;
      if (event.key === "wedding_active_theme") {
        if (event.newValue && THEMES_DATA[event.newValue]) setActiveTheme(event.newValue);
        return;
      }

      let value;
      try {
        value = event.newValue === null ? null : JSON.parse(event.newValue);
      } catch (error) {
        console.warn(`Ignoring invalid saved data for "${event.key}".`, error);
        return;
      }

      switch (event.key) {
        case "wedding_details_v3":
          if (value && typeof value === "object" && !Array.isArray(value)) {
            setWeddingDetails({ ...WEDDING_DETAILS, ...value });
          }
          break;
        case "wedding_current_user":
          if (value === null || isStoredObject(value)) {
            setCurrentUser(value);
            setViewMode(value?.role === "admin" ? "admin" : "guest");
          }
          break;
        case "wedding_registered_user":
          if (value === null || isStoredObject(value)) setRegisteredUser(value);
          break;
        case "wedding_players":
          if (Array.isArray(value)) setPlayers(value);
          break;
        case "wedding_game_rounds":
          if (Array.isArray(value)) setGameRounds(value);
          break;
        case "wedding_team_bonuses":
          if (isStoredObject(value)) setTeamBonuses(value);
          break;
        case "wedding_events":
          if (Array.isArray(value)) setEvents(value);
          break;
        case "wedding_invitees":
          if (Array.isArray(value)) setInvitees(value);
          break;
        case "wedding_finances":
          if (Array.isArray(value)) setFinances(value);
          break;
        case "wedding_users":
          if (Array.isArray(value)) setUsers(value);
          break;
        case "wedding_rsvps":
          if (Array.isArray(value)) setRsvps(value);
          break;
        case "wedding_photos":
          if (Array.isArray(value)) setPhotos(value);
          break;
        default:
          break;
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  // Listen to cross-tab live sync events
  useEffect(() => {
    const unsubscribe = subscribeToSyncEvents((event) => {
      if (event.type === "PLAYERS_UPDATED" && Array.isArray(event.payload)) {
        setPlayers(event.payload);
      }
      if (event.type === "WEDDING_DETAILS_UPDATED" && event.payload) {
        setWeddingDetails((previous) => ({
          ...WEDDING_DETAILS,
          ...previous,
          ...event.payload
        }));
      }
      if (event.type === "ROUNDS_UPDATED" && Array.isArray(event.payload)) {
        setGameRounds(event.payload);
      }
      if (event.type === "BONUSES_UPDATED" && event.payload) {
        setTeamBonuses(event.payload);
      }
      if (event.type === "EVENTS_UPDATED" && Array.isArray(event.payload)) {
        setEvents(event.payload);
      }
      if (event.type === "PHOTOS_UPDATED" && Array.isArray(event.payload)) {
        setPhotos(event.payload);
      }
    });
    return unsubscribe;
  }, []);

  // Compute live team scores
  const bridePlayerScore = players
    .filter((p) => p.side === "bride")
    .reduce((acc, curr) => acc + (Number(curr.score) || 0), 0);
  const groomPlayerScore = players
    .filter((p) => p.side === "groom")
    .reduce((acc, curr) => acc + (Number(curr.score) || 0), 0);

  const totalTeamBrideScore = bridePlayerScore + (teamBonuses.bride || 0);
  const totalTeamGroomScore = groomPlayerScore + (teamBonuses.groom || 0);

  // Switch Theme
  const switchTheme = (themeName) => {
    setActiveTheme(themeName);
  };

  // Update shared wedding details for admin edits and guest views
  const updateWeddingDetails = (updates) => {
    setWeddingDetails((previous) => {
      const next = {
        ...WEDDING_DETAILS,
        ...previous,
        ...updates
      };
      writeStoredValue("wedding_details_v3", next);
      broadcastEvent("WEDDING_DETAILS_UPDATED", next);
      return next;
    });
  };

  // Login handler
  const login = (username, password) => {
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    const matched = users.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === cleanPass
    );

    if (matched) {
      setCurrentUser(matched);
      if (matched.role === "admin") {
        setViewMode("admin");
      } else {
        setViewMode("guest");
        // Set guest theme preference based on side
        if (matched.side === "groom") {
          setActiveTheme("coastal");
        } else if (matched.side === "bride") {
          setActiveTheme("forest");
        }
        // Also register player if not registered
        if (!registeredUser) {
          setRegisteredUser({
            id: matched.id,
            name: matched.name,
            side: matched.side === "both" ? "groom" : matched.side,
            team: matched.side === "bride" ? "Team Forest (Bride)" : "Team Coastal (Groom)",
            score: 50,
            city: "Karnataka"
          });
        }
      }
      return { success: true, user: matched };
    }
    return { success: false, message: "Invalid username or password. Please verify credentials." };
  };

  const logout = () => {
    setCurrentUser(null);
    setViewMode("guest");
    removeStoredValue("wedding_current_user");
  };

  // Register Guest in Game
  const registerGuest = (name, side, city = "Kundapura") => {
    const prefix = side === "bride" ? "B" : "G";
    const existingSameSide = players.filter((p) => p.side === side);
    
    let maxNum = 0;
    existingSameSide.forEach((p) => {
      if (p.id.startsWith(prefix)) {
        const num = parseInt(p.id.replace(prefix, ""), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });

    const newId = `${prefix}${maxNum + 1}`;
    const newPlayer = {
      id: newId,
      name: name.trim(),
      side,
      team: side === "bride" ? "Team Forest (Bride)" : "Team Coastal (Groom)",
      score: 0,
      city: city.trim() || (side === "bride" ? "Dandeli" : "Kundapura"),
      registeredAt: new Date().toISOString()
    };

    setPlayers((prev) => [newPlayer, ...prev]);
    setRegisteredUser(newPlayer);
    setActiveTheme(side === "bride" ? "forest" : "coastal");
    return newPlayer;
  };

  // Award Points
  const awardPlayerPoints = (playerId, points, reason = "Game Achievement") => {
    const pts = Number(points);
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id === playerId) {
          const updatedScore = (p.score || 0) + pts;
          if (registeredUser && registeredUser.id === playerId) {
            setRegisteredUser({ ...registeredUser, score: updatedScore });
          }
          return { ...p, score: updatedScore };
        }
        return p;
      })
    );
  };

  const awardTeamPoints = (side, points, reason = "Team Victory") => {
    const pts = Number(points);
    setTeamBonuses((prev) => ({
      ...prev,
      [side]: (prev[side] || 0) + pts
    }));
  };

  // Invitee actions (tick / checkbox when invited)
  const toggleInvited = (id) => {
    setInvitees((prev) =>
      prev.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              isInvited: !inv.isInvited,
              invitedAt: !inv.isInvited ? new Date().toISOString() : null
            }
          : inv
      )
    );
  };

  const addInvitee = (newInv) => {
    const item = {
      id: "inv-" + Date.now(),
      name: newInv.name,
      phone: (newInv.phone || "").replace(/[^0-9]/g, ""),
      category: newInv.category || "Friends",
      side: newInv.side || "Both Sides",
      guestsCount: Number(newInv.guestsCount) || 1,
      isInvited: !!newInv.isInvited,
      city: newInv.city || "Kundapura",
      accommodation: newInv.accommodation || "Not Required",
      rsvpStatus: "Pending",
      invitedAt: newInv.isInvited ? new Date().toISOString() : null
    };
    setInvitees((prev) => [item, ...prev]);
    return item;
  };

  const bulkAddInvitees = (newList) => {
    const formatted = newList.map((item, idx) => ({
      id: "inv-" + (Date.now() + idx),
      name: item.name.trim(),
      phone: (item.phone || "").replace(/[^0-9]/g, ""),
      category: item.category || "Guest",
      side: item.side || "Both Sides",
      guestsCount: Number(item.guestsCount) || 2,
      isInvited: !!item.isInvited,
      city: item.city || "Kundapura",
      accommodation: item.accommodation || "Not Required",
      rsvpStatus: "Pending",
      invitedAt: item.isInvited ? new Date().toISOString() : null
    }));
    setInvitees((prev) => [...formatted, ...prev]);
  };

  const deleteInvitee = (id) => {
    setInvitees((prev) => prev.filter((inv) => inv.id !== id));
  };

  // Marriage Finance Tracker actions (Agreed Amount vs Paid Amount)
  const addExpense = (newExpense) => {
    const agreed = Number(newExpense.agreedAmount) || 0;
    const paid = Number(newExpense.paidAmount) || 0;
    const item = {
      id: "fin-" + Date.now(),
      vendorName: newExpense.vendorName,
      serviceCategory: newExpense.serviceCategory || "General",
      agreedAmount: agreed,
      paidAmount: paid,
      paymentMethod: newExpense.paymentMethod || "UPI (Google Pay)",
      lastPaymentDate: newExpense.lastPaymentDate || new Date().toISOString().split("T")[0],
      status: paid >= agreed ? "Paid in Full" : paid > 0 ? "Partially Paid" : "Unpaid",
      phone: newExpense.phone || "",
      notes: newExpense.notes || ""
    };
    setFinances((prev) => [item, ...prev]);
    return item;
  };

  const updateExpense = (id, updatedFields) => {
    setFinances((prev) =>
      prev.map((exp) => {
        if (exp.id === id) {
          const agreed = updatedFields.agreedAmount !== undefined ? Number(updatedFields.agreedAmount) : exp.agreedAmount;
          const paid = updatedFields.paidAmount !== undefined ? Number(updatedFields.paidAmount) : exp.paidAmount;
          return {
            ...exp,
            ...updatedFields,
            agreedAmount: agreed,
            paidAmount: paid,
            status: paid >= agreed ? "Paid in Full" : paid > 0 ? "Partially Paid" : "Unpaid"
          };
        }
        return exp;
      })
    );
  };

  const deleteExpense = (id) => {
    setFinances((prev) => prev.filter((exp) => exp.id !== id));
  };

  // User Master actions
  const addUser = (newUser) => {
    const item = {
      id: "usr-" + Date.now(),
      username: newUser.username.trim().toLowerCase(),
      password: newUser.password.trim(),
      name: newUser.name.trim(),
      role: newUser.role || "user",
      side: newUser.side || "both",
      phone: newUser.phone || "",
      avatar: newUser.role === "admin" ? "👑" : newUser.side === "bride" ? "🌿" : "🌊",
      assignedRoom: newUser.assignedRoom || "Standard"
    };
    setUsers((prev) => [item, ...prev]);
    return item;
  };

  const updateUser = (id, updatedFields) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, ...updatedFields } : u))
    );
  };

  const deleteUser = (id) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
  };

  // Auto generate user credentials for invitees who don't have accounts
  const autoGenerateUsersFromInvitees = () => {
    const newAccounts = [];
    invitees.forEach((inv) => {
      const cleanName = inv.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      const username = `guest_${cleanName.slice(0, 10)}_${inv.id.slice(-3)}`;
      const password = `vivah${Math.floor(100 + Math.random() * 900)}`;

      const exists = users.some((u) => u.phone === inv.phone || u.name === inv.name);
      if (!exists) {
        newAccounts.push({
          id: "usr-" + Date.now() + Math.floor(Math.random() * 1000),
          username,
          password,
          name: inv.name,
          role: "user",
          side: inv.side.toLowerCase().includes("bride") ? "bride" : inv.side.toLowerCase().includes("groom") ? "groom" : "both",
          phone: inv.phone,
          avatar: inv.side.toLowerCase().includes("bride") ? "🌿" : "🌊",
          assignedRoom: inv.accommodation || "To be allocated"
        });
      }
    });

    if (newAccounts.length > 0) {
      setUsers((prev) => [...newAccounts, ...prev]);
    }
    return newAccounts.length;
  };

  // Game & Interactive Challenge actions
  const addGameRound = (newRound) => {
    const item = {
      id: "gm-" + Date.now(),
      title: newRound.title,
      category: newRound.category || "Interactive Challenge",
      desc: newRound.desc || "",
      pointsPerWin: Number(newRound.pointsPerWin) || 20,
      status: newRound.status || "Upcoming",
      winnerSide: null,
      qrCodeData: `https://harshithwedsnidhi.com/games/gm-${Date.now()}`
    };
    setGameRounds((prev) => [...prev, item]);
    return item;
  };

  const updateGameRound = (id, updatedFields) => {
    setGameRounds((prev) =>
      prev.map((g) => (g.id === id ? { ...g, ...updatedFields } : g))
    );
  };

  const deleteGameRound = (id) => {
    setGameRounds((prev) => prev.filter((g) => g.id !== id));
  };

  // Event details update action
  const updateEvent = (id, updatedFields) => {
    setSyncedEvents((prev) =>
      prev.map((evt) => (evt.id === id ? { ...evt, ...updatedFields } : evt))
    );
  };

  const addPhoto = (newPhoto) => {
    const item = {
      id: "ph-" + Date.now(),
      title: newPhoto.title.trim(),
      category: newPhoto.category || "Lovely Memories",
      url: newPhoto.url.trim(),
      caption: (newPhoto.caption || "").trim()
    };
    setSyncedPhotos((prev) => [item, ...prev]);
    return item;
  };

  const deletePhoto = (id) => {
    setSyncedPhotos((prev) => prev.filter((photo) => photo.id !== id));
  };

  // RSVP submission
  const submitRsvp = (rsvpData) => {
    const normalizedPhone = String(rsvpData.phone || "").replace(/\D/g, "");
    const normalizedName = String(rsvpData.name || "").trim().toLowerCase();
    const matchingRsvp = rsvps.find((rsvp) =>
      (normalizedPhone && String(rsvp.phone || "").replace(/\D/g, "") === normalizedPhone) ||
      String(rsvp.name || "").trim().toLowerCase() === normalizedName
    );
    const item = {
      id: matchingRsvp?.id || "rsvp-" + Date.now(),
      name: String(rsvpData.name || "").trim(),
      phone: normalizedPhone,
      side: rsvpData.side || "Both Sides",
      guestsCount: Math.max(1, Number(rsvpData.guestsCount) || 1),
      events: Array.isArray(rsvpData.events) ? rsvpData.events : ["evt-muhurtham"],
      dietary: rsvpData.dietary || "Traditional GSB Vegetarian Feast",
      accommodation: rsvpData.accommodation || "Not Required",
      submittedAt: new Date().toISOString()
    };
    setRsvps((prev) => [
      item,
      ...prev.filter((rsvp) =>
        !(
          (normalizedPhone && String(rsvp.phone || "").replace(/\D/g, "") === normalizedPhone) ||
          String(rsvp.name || "").trim().toLowerCase() === normalizedName
        )
      )
    ]);

    // Update invitee if found by phone or name
    setInvitees((prev) => {
      const hasPhoneMatch = normalizedPhone && prev.some(
        (invitee) => String(invitee.phone || "").replace(/\D/g, "") === normalizedPhone
      );
      return prev.map((invitee) => {
        const matches = hasPhoneMatch
          ? String(invitee.phone || "").replace(/\D/g, "") === normalizedPhone
          : String(invitee.name || "").trim().toLowerCase() === normalizedName;
        return matches
          ? {
              ...invitee,
              rsvpStatus: "Confirmed",
              guestsCount: Math.max(1, Number(rsvpData.guestsCount) || invitee.guestsCount || 1),
              accommodation: rsvpData.accommodation || invitee.accommodation
            }
          : invitee;
      });
    });

    return item;
  };

  const deleteRsvp = (id) => {
    const deleted = rsvps.find((rsvp) => rsvp.id === id);
    setRsvps((prev) => prev.filter((rsvp) => rsvp.id !== id));
    if (!deleted) return;

    const deletedPhone = String(deleted.phone || "").replace(/\D/g, "");
    const deletedName = String(deleted.name || "").trim().toLowerCase();
    const responseStillExists = rsvps.some((rsvp) => {
      if (rsvp.id === id) return false;
      return deletedPhone
        ? String(rsvp.phone || "").replace(/\D/g, "") === deletedPhone
        : String(rsvp.name || "").trim().toLowerCase() === deletedName;
    });
    if (responseStillExists) return;

    setInvitees((prev) => {
      const hasPhoneMatch = deletedPhone && prev.some(
        (invitee) => String(invitee.phone || "").replace(/\D/g, "") === deletedPhone
      );
      return prev.map((invitee) => {
        const matches = hasPhoneMatch
          ? String(invitee.phone || "").replace(/\D/g, "") === deletedPhone
          : String(invitee.name || "").trim().toLowerCase() === deletedName;
        return matches ? { ...invitee, rsvpStatus: "Pending" } : invitee;
      });
    });
  };

  return (
    <WeddingContext.Provider
      value={{
        weddingDetails,
        setWeddingDetails,
        updateWeddingDetails,
        activeTheme,
        switchTheme,
        themeData: THEMES_DATA[activeTheme] || THEMES_DATA.coastal,
        currentUser,
        login,
        logout,
        registeredUser,
        setRegisteredUser,
        registerGuest,
        players,
        gameRounds,
        teamBonuses,
        totalTeamBrideScore,
        totalTeamGroomScore,
        awardPlayerPoints,
        awardTeamPoints,
        events,
        setEvents: setSyncedEvents,
        updateEvent,
        invitees,
        toggleInvited,
        addInvitee,
        bulkAddInvitees,
        deleteInvitee,
        finances,
        addExpense,
        updateExpense,
        deleteExpense,
        users,
        addUser,
        updateUser,
        deleteUser,
        autoGenerateUsersFromInvitees,
        addGameRound,
        updateGameRound,
        deleteGameRound,
        rsvps,
        submitRsvp,
        deleteRsvp,
        photos,
        setPhotos: setSyncedPhotos,
        addPhoto,
        deletePhoto,
        viewMode,
        setViewMode,
        adminTab,
        setAdminTab,
        activeMobileTab,
        setActiveMobileTab,
        isMusicPlaying,
        setIsMusicPlaying
      }}
    >
      {children}
    </WeddingContext.Provider>
  );
};

export const useWedding = () => {
  const context = useContext(WeddingContext);
  if (!context) {
    throw new Error("useWedding must be used within a WeddingProvider");
  }
  return context;
};
