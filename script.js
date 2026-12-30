
/* =========================================
   CRICHAMMER - MULTIPLAYER APPLICATION
========================================= */

const SUPABASE_URL = "https://vutuficjwirlcptgzrud.supabase.co";
const SUPABASE_KEY = "sb_publishable_wsuMoeRW__p4d5yArTvKIg_mri8kpKv";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

/* =========================================
   DOM ELEMENTS
========================================= */

const createRoomBtn = document.getElementById("createRoomBtn");
const joinRoomBtn = document.getElementById("joinRoomBtn");

const createModal = document.getElementById("createModal");
const joinModal = document.getElementById("joinModal");

const createRoomForm = document.getElementById("createRoomForm");
const joinRoomForm = document.getElementById("joinRoomForm");

const toast = document.getElementById("toast");
const lobbyScreen = document.getElementById("lobbyScreen");
const auctionScreen = document.getElementById("auctionScreen");

const franchises = [
  { code: "CSK", name: "Chennai Super Kings" },
  { code: "MI", name: "Mumbai Indians" },
  { code: "RCB", name: "Royal Challengers Bengaluru" },
  { code: "KKR", name: "Kolkata Knight Riders" },
  { code: "SRH", name: "Sunrisers Hyderabad" },
  { code: "RR", name: "Rajasthan Royals" },
  { code: "DC", name: "Delhi Capitals" },
  { code: "PBKS", name: "Punjab Kings" },
  { code: "GT", name: "Gujarat Titans" },
  { code: "LSG", name: "Lucknow Super Giants" }
];

let toastTimeout;
let currentRoom = null;
let currentUserId = null;
let participants = [];
let roomChannel = null;
let selectedFranchise = null;

let auctionPollInterval = null;
let auctionState = null;
let auctionAdvanceInProgress = false;
let auctionStateInProgress = false;
let mySquadData = null;
let mySquadRoomId = null;
let mySquadLastSoldCount = -1;
let mySquadLoadInProgress = false;
let lobbyMembershipInterval = null;
let lobbyMembershipCheckInProgress = false;

/* =========================================
   TEAM MANAGEMENT STATE
========================================= */

let teamManagementSquad = [];
let teamManagementSavedXI = [];
let teamManagementSelected = [];

let teamManagementCaptain = "";
let teamManagementViceCaptain = "";
let teamManagementWicketkeeper = "";

let teamManagementRoomId = null;
let teamManagementLoaded = false;
let teamManagementLoading = false;
let teamManagementFilter = "all";

/* =========================================
   CRICHAMMER SOUND & ANNOUNCEMENT ENGINE
========================================= */

let auctionAudioContext = null;

let auctionSoundsEnabled =
  localStorage.getItem("crichammer_sound_enabled") !== "false";

let announcementTimeout = null;
let lastAnnouncementKey = "";
let lastCountdownSecond = null;
let lastCountdownPlayer = "";

function getAuctionAudioContext() {
  if (!auctionAudioContext) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return null;

    auctionAudioContext = new AudioContextClass();
  }

  if (auctionAudioContext.state === "suspended") {
    auctionAudioContext.resume().catch(() => {});
  }

  return auctionAudioContext;
}

function playAuctionTone(
  frequency,
  duration = 0.1,
  type = "sine",
  volume = 0.035,
  endFrequency = null
) {
  if (!auctionSoundsEnabled) return;

  const ctx = getAuctionAudioContext();
  if (!ctx) return;

  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  const now = ctx.currentTime;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);

  if (endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFrequency),
      now + duration
    );
  }

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    now + duration
  );

  oscillator.connect(gain);
  gain.connect(ctx.destination);

  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playAuctionSound(type) {
  if (!auctionSoundsEnabled) return;

  switch (type) {
    case "click":
      playAuctionTone(850, 0.045, "sine", 0.018);
      break;

    case "bid":
      playAuctionTone(620, 0.10, "triangle", 0.045);
      setTimeout(() => {
        playAuctionTone(920, 0.13, "triangle", 0.04);
      }, 75);
      break;

    case "sold":
      playAuctionTone(220, 0.18, "triangle", 0.07);
      setTimeout(() => {
        playAuctionTone(440, 0.18, "triangle", 0.055);
      }, 100);
      setTimeout(() => {
        playAuctionTone(660, 0.24, "sine", 0.05);
      }, 210);
      break;

    case "unsold":
      playAuctionTone(480, 0.12, "triangle", 0.045, 330);
      setTimeout(() => {
        playAuctionTone(300, 0.20, "triangle", 0.04, 190);
      }, 110);
      break;

    case "tick":
      playAuctionTone(1050, 0.045, "square", 0.012);
      break;

    case "pause":
      playAuctionTone(420, 0.10, "sine", 0.025);
      break;

    case "resume":
      playAuctionTone(550, 0.12, "sine", 0.035);
      break;

    case "skip":
      playAuctionTone(500, 0.10, "triangle", 0.025, 700);
      break;

    case "complete":
      playAuctionTone(330, 0.18, "triangle", 0.05);
      setTimeout(() => playAuctionTone(495, 0.18, "triangle", 0.05), 140);
      setTimeout(() => playAuctionTone(660, 0.30, "sine", 0.045), 280);
      break;
  }
}

/* Sound toggle */
function updateSoundToggle() {
  const button = document.getElementById("soundToggleBtn");
  if (!button) return;

  button.textContent = auctionSoundsEnabled
    ? "🔊 SOUND ON"
    : "🔇 SOUND OFF";

  button.classList.toggle(
    "sound-muted",
    !auctionSoundsEnabled
  );

  button.setAttribute(
    "aria-label",
    auctionSoundsEnabled
      ? "Mute sound effects"
      : "Enable sound effects"
  );
}

document.getElementById("soundToggleBtn")?.addEventListener(
  "click",
  () => {
    auctionSoundsEnabled = !auctionSoundsEnabled;

    localStorage.setItem(
      "crichammer_sound_enabled",
      String(auctionSoundsEnabled)
    );

    updateSoundToggle();

    if (auctionSoundsEnabled) {
      playAuctionSound("resume");
    }
  }
);

updateSoundToggle();

/* Subtle sound on ordinary button clicks */
document.addEventListener("click", event => {
  const button = event.target.closest("button");

  if (!button || button.disabled) return;

  const specialButtons = [
    "soundToggleBtn",
    "placeBidBtn",
    "skipCurrentPlayerBtn",
    "endAuctionBtn",
    "pauseAuctionBtn",
    "resumeAuctionBtn"
  ];

  if (specialButtons.includes(button.id)) return;

  playAuctionSound("click");
}, true);

/* =========================================
   SOLD / UNSOLD ANNOUNCEMENTS
========================================= */

function showAuctionAnnouncement(type, player, bidder, amount) {
  const panel = document.getElementById("auctionAnnouncement");

  if (!panel || !player) return;

  const sold = type === "sold";

  const status = document.getElementById("announcementStatus");
  const playerName = document.getElementById("announcementPlayerName");
  const team = document.getElementById("announcementTeam");
  const owner = document.getElementById("announcementOwner");
  const price = document.getElementById("announcementPrice");
  const footer = document.getElementById("announcementFooter");

  panel.classList.remove("sold", "unsold", "active");
  panel.hidden = false;

  // Restart animation cleanly.
  void panel.offsetWidth;

  panel.classList.add(sold ? "sold" : "unsold", "active");

  status.textContent = sold ? "SOLD!" : "UNSOLD";
  playerName.textContent = player.player_name || "PLAYER";

  if (sold && bidder) {
    team.textContent = `TO ${bidder.franchise_code || "TEAM"}`;
    owner.textContent = `(${bidder.owner_name || "OWNER"})`;
    price.textContent = formatLakhs(amount || 0);
    footer.textContent = "SUCCESSFULLY SOLD";
  } else {
    team.textContent = "NO WINNING BID";
    owner.textContent = "RETURNING TO UNSOLD POOL";
    price.textContent = "UNSOLD";
    footer.textContent = "BETTER LUCK NEXT TIME";
  }

  playAuctionSound(sold ? "sold" : "unsold");

  clearTimeout(announcementTimeout);

  announcementTimeout = setTimeout(() => {
    panel.classList.remove("active");
    panel.hidden = true;
  }, 1650);
}

/* Detect completed player transitions from Supabase state */
function detectAuctionPlayerOutcome(previous, next) {
  if (!previous || !next || !previous.current_player) return;

  const oldProgress = previous.queue_progress || {};
  const newProgress = next.queue_progress || {};

  const soldIncreased =
    Number(newProgress.sold || 0) >
    Number(oldProgress.sold || 0);

  const unsoldIncreased =
    Number(newProgress.unsold || 0) >
    Number(oldProgress.unsold || 0);

  const player = previous.current_player;

  if (soldIncreased) {
    const bidder = previous.highest_bidder;

    const key = `SOLD-${player.player_name}-${newProgress.sold}`;

    if (key !== lastAnnouncementKey) {
      lastAnnouncementKey = key;

      showAuctionAnnouncement(
        "sold",
        player,
        bidder,
        previous.current_bid_lakhs
      );
    }

  } else if (unsoldIncreased) {
    const key = `UNSOLD-${player.player_name}-${newProgress.unsold}`;

    if (key !== lastAnnouncementKey) {
      lastAnnouncementKey = key;

      showAuctionAnnouncement(
        "unsold",
        player,
        null,
        0
      );
    }
  }
}

/* =========================================
   GENERAL HELPERS
========================================= */

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimeout);

  toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 4000);
}

function openModal(modal) {
  modal.classList.add("active");
  document.body.style.overflow = "hidden";
}

function closeModal(modal) {
  modal.classList.remove("active");
  document.body.style.overflow = "";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function getFranchiseName(code) {
  return franchises.find(item => item.code === code)?.name || "Not selected";
}

/* =========================================
   MODALS
========================================= */

createRoomBtn.addEventListener("click", () => {
  openModal(createModal);
});

joinRoomBtn.addEventListener("click", () => {
  openModal(joinModal);
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(document.getElementById(button.dataset.close));
  });
});

document.querySelectorAll(".modal-overlay").forEach(overlay => {
  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeModal(overlay);
  });
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    document.querySelectorAll(".modal-overlay.active").forEach(closeModal);
  }
});

/* =========================================
   SUPABASE AUTHENTICATION
========================================= */

async function ensureSession() {
  const {
    data: { session },
    error: sessionError
  } = await supabaseClient.auth.getSession();

  if (sessionError) throw sessionError;

  if (session) return session;

  const { data, error } =
    await supabaseClient.auth.signInAnonymously();

  if (error) throw error;

  if (!data.session) {
    throw new Error("Unable to create your guest session.");
  }

  return data.session;
}

/* =========================================
   SCREEN NAVIGATION
========================================= */

function showHomeScreen() {
  stopLobbyMembershipCheck();
  document.getElementById("lobbyScreenExitActions")?.remove();
  document.getElementById("auctionScreenExitActions")?.remove();
  document.querySelector(".hero").hidden = false;
  document.querySelector(".auction-formats").hidden = false;
  document.querySelector(".franchises-section").hidden = false;
  document.querySelector("footer").hidden = false;

  lobbyScreen.hidden = true;
  auctionScreen.hidden = true;

  stopAuctionPolling();
}

function stopLobbyMembershipCheck() {
  if (lobbyMembershipInterval) {
    clearInterval(lobbyMembershipInterval);
  }

  lobbyMembershipInterval = null;
}

async function checkLobbyMembership() {
  if (
    !currentRoom?.room_id ||
    currentRoom.status !== "lobby" ||
    lobbyMembershipCheckInProgress
  ) {
    return;
  }

  lobbyMembershipCheckInProgress = true;

  try {
    const { data, error } = await supabaseClient
      .from("participants")
      .select("id")
      .eq("room_id", currentRoom.room_id)
      .eq("user_id", currentUserId)
      .is("left_at", null)
      .maybeSingle();

    if (error) {
      console.warn("MEMBERSHIP CHECK:", error.message);
      return;
    }

    if (!data) {
      localStorage.removeItem("crichammer_current_room");

      stopLobbyMembershipCheck();

      if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
        roomChannel = null;
      }

      currentRoom = null;
      participants = [];
      auctionState = null;

      showHomeScreen();
      showToast("You were removed from this room.");
    }

  } finally {
    lobbyMembershipCheckInProgress = false;
  }
}

function startLobbyMembershipCheck() {
  stopLobbyMembershipCheck();

  lobbyMembershipInterval = setInterval(
    checkLobbyMembership,
    2500
  );
}

function showLobbyScreen() {
  startLobbyMembershipCheck();
  document.querySelector(".hero").hidden = true;
  document.querySelector(".auction-formats").hidden = true;
  document.querySelector(".franchises-section").hidden = true;
  document.querySelector("footer").hidden = true;

  lobbyScreen.hidden = false;
  document.getElementById("auctionScreen").hidden = true;

  stopAuctionPolling();
  ensureLeaveRoomButton("lobbyScreen");

  window.scrollTo({ top: 0, behavior: "smooth" });
}



function showAuctionScreen() {
  stopLobbyMembershipCheck();
  const auctionScreen = document.getElementById("auctionScreen");
  const wasHidden = auctionScreen.hidden;

  document.querySelector(".hero").hidden = true;
  document.querySelector(".auction-formats").hidden = true;
  document.querySelector(".franchises-section").hidden = true;
  document.querySelector("footer").hidden = true;

  lobbyScreen.hidden = true;
  auctionScreen.hidden = false;

  ensureLeaveRoomButton("auctionScreen");

  if (wasHidden) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function ensureLeaveRoomButton(screenId) {
  const screen = document.getElementById(screenId);
  if (!screen || !currentRoom) return;

  const barId = `${screenId}ExitActions`;

  if (document.getElementById(barId)) return;

  const bar = document.createElement("div");
  bar.id = barId;
  bar.className = "crichammer-exit-actions";

  bar.innerHTML = `
    <div>
      <span class="exit-room-label">CURRENT ROOM</span>
      <strong>${escapeHTML(currentRoom.room_code || "")}</strong>
    </div>
    <button type="button" class="leave-room-button">
      LEAVE ROOM
    </button>
  `;

  bar.querySelector("button").addEventListener("click", leaveCurrentRoom);

  screen.prepend(bar);
}

async function leaveCurrentRoom() {
  if (!currentRoom?.room_id) return;

  const confirmed = confirm(
    currentRoom.status === "auction"
      ? "Leave this auction? Your franchise, purchased players and purse will remain preserved, but you will no longer be able to bid."
      : "Are you sure you want to leave this room?"
  );

  if (!confirmed) return;

  try {
    const { data, error } = await supabaseClient.rpc(
      "leave_crichammer_room",
      { p_room_id: currentRoom.room_id }
    );

    if (error) throw error;

    const message = data?.message || "You left the room.";

    localStorage.removeItem("crichammer_current_room");

    stopAuctionPolling();

    if (roomChannel) {
      await supabaseClient.removeChannel(roomChannel);
      roomChannel = null;
    }

    currentRoom = null;
    participants = [];
    auctionState = null;

    showHomeScreen();
    showToast(message);

  } catch (error) {
    console.error("LEAVE ROOM ERROR:", error);
    showToast(error.message || "Unable to leave room.");
  }
}


async function kickParticipant(participantId, participantName) {
  if (!currentRoom?.is_host) {
    showToast("Only the host can kick participants.");
    return;
  }

  const confirmed = confirm(
    currentRoom.status === "auction"
      ? `Kick ${participantName} from the auction? Their franchise, purchased players and purse will remain preserved, but they will no longer be able to bid.`
      : `Kick ${participantName} from this room?`
  );

  if (!confirmed) return;

  try {
    const { error } = await supabaseClient.rpc(
      "kick_crichammer_participant",
      {
        p_room_id: currentRoom.room_id,
        p_participant_id: participantId
      }
    );

    if (error) throw error;

    showToast(`${participantName} was removed from the room.`);

    await refreshParticipants();

    if (currentRoom?.status === "auction") {
      await loadAuctionState();
    }

  } catch (error) {
    console.error("KICK PARTICIPANT ERROR:", error);
    showToast(error.message || "Unable to kick participant.");
  }
}

/* =========================================
   CREATE ROOM
========================================= */

createRoomForm.addEventListener("submit", async event => {
  event.preventDefault();

  const button = createRoomForm.querySelector('button[type="submit"]');

  const ownerName = document
    .getElementById("createOwnerName")
    .value.trim();

  const auctionType = document.querySelector(
    'input[name="auctionType"]:checked'
  )?.value;

  if (ownerName.length < 2 || ownerName.length > 30) {
    showToast("Owner name must contain 2 to 30 characters.");
    return;
  }

  button.disabled = true;
  button.textContent = "CREATING ROOM...";

  try {
    await ensureSession();

    const { data, error } = await supabaseClient.rpc(
      "create_crichammer_room",
      {
        p_owner_name: ownerName,
        p_auction_type: auctionType
      }
    );

    if (error) throw error;

    localStorage.setItem(
      "crichammer_current_room",
      JSON.stringify(data)
    );

    closeModal(createModal);

    await loadLobby(data);

    showToast(`Room ${data.room_code} created successfully!`);

  } catch (error) {
    console.error("CREATE ROOM ERROR:", error);
    showToast(error.message || "Unable to create room.");
  } finally {
    button.disabled = false;
    button.innerHTML = 'CONTINUE <span>→</span>';
  }
});

/* =========================================
   JOIN ROOM
========================================= */

joinRoomForm.addEventListener("submit", async event => {
  event.preventDefault();

  const button = joinRoomForm.querySelector('button[type="submit"]');

  const ownerName = document
    .getElementById("joinOwnerName")
    .value.trim();

  const roomCode = document
    .getElementById("roomCode")
    .value.trim()
    .toUpperCase();

  if (ownerName.length < 2 || ownerName.length > 30) {
    showToast("Owner name must contain 2 to 30 characters.");
    return;
  }

  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    showToast("Please enter a valid six-character room code.");
    return;
  }

  button.disabled = true;
  button.textContent = "JOINING ROOM...";

  try {
    await ensureSession();

    const { data, error } = await supabaseClient.rpc(
      "join_crichammer_room",
      {
        p_room_code: roomCode,
        p_owner_name: ownerName
      }
    );

    if (error) throw error;

    localStorage.setItem(
      "crichammer_current_room",
      JSON.stringify(data)
    );

    closeModal(joinModal);

    await loadLobby(data);

    showToast(`Successfully joined room ${data.room_code}!`);

  } catch (error) {
    console.error("JOIN ROOM ERROR:", error);
    showToast(error.message || "Unable to join room.");
  } finally {
    button.disabled = false;
    button.innerHTML = 'JOIN AUCTION <span>→</span>';
  }
});

/* =========================================
   LOAD LOBBY
========================================= */

async function loadLobby(roomData) {
  if (!roomData?.room_id) {
    throw new Error("Room information is missing.");
  }

  const session = await ensureSession();
  currentUserId = session.user.id;
  currentRoom = roomData;

  const { data: room, error: roomError } = await supabaseClient
    .from("rooms")
    .select("*")
    .eq("id", roomData.room_id)
    .single();

  if (roomError) throw roomError;

    const { data: member, error: memberError } = await supabaseClient
    .from("participants")
    .select("id")
    .eq("room_id", roomData.room_id)
    .eq("user_id", currentUserId)
    .is("left_at", null)
    .maybeSingle();

  if (memberError) throw memberError;

  if (!member) {
    throw new Error("Your participant session was not found in this room.");
  }

  currentRoom = {
    ...roomData,
    ...room,
    is_host: room.host_user_id === currentUserId
  };

  localStorage.setItem(
    "crichammer_current_room",
    JSON.stringify(currentRoom)
  );

  document.getElementById("lobbyRoomCode").textContent =
    room.room_code;

  document.getElementById("lobbyAuctionType").textContent =
    room.auction_type.toUpperCase() + " AUCTION";

  document.getElementById("lobbyPurse").textContent =
    `₹${room.purse} CR`;

  document.getElementById("lobbyPlayerLimit").textContent =
    `${room.player_limit} PLAYERS`;

  await refreshParticipants();

  setupRealtime();

  if (room.status === "lobby") {
    showLobbyScreen();
  } else {
    showAuctionScreen();
    startAuctionPolling();
    await loadAuctionState();
  }
}

/* =========================================
   LOAD PARTICIPANTS
========================================= */


async function refreshParticipants() {
  if (!currentRoom) return;

  const { data, error } = await supabaseClient
    .from("participants")
    .select("*")
    .eq("room_id", currentRoom.room_id)
    .order("joined_at", { ascending: true });

  if (error) {
    console.error("PARTICIPANT LOAD ERROR:", error);
    showToast("Unable to load participants.");
    return;
  }

  participants = data || [];

  const me = participants.find(
    participant => participant.user_id === currentUserId
  );

  // The participant was removed or left.
  // Their database membership is no longer active.
  if (!me || me.left_at) {
    localStorage.removeItem("crichammer_current_room");

    stopAuctionPolling();

    if (roomChannel) {
      supabaseClient.removeChannel(roomChannel);
      roomChannel = null;
    }

    currentRoom = null;
    participants = [];
    auctionState = null;

    showHomeScreen();
    showToast("You are no longer a member of this room.");
    return;
  }

  currentRoom.is_host = Boolean(me.is_host);
  selectedFranchise = me.franchise_code || null;

  // Lobby displays active participants only.
  renderFranchises();
  renderParticipants();
  updateReadyButton();
  updateStartButton();

  // During an auction, refresh the live team display too.
  if (currentRoom.status === "auction") {
    renderAuctionState(auctionState);
  }
}


/* =========================================
   RENDER FRANCHISES
========================================= */

function renderFranchises() {
  const grid = document.getElementById("lobbyFranchiseGrid");

  grid.innerHTML = "";

  const myParticipant = participants.find(
    item => item.user_id === currentUserId
  );

  const myFranchise = myParticipant?.franchise_code || null;

  franchises.forEach(franchise => {
    const owner = participants.find(
      item =>
        item.franchise_code === franchise.code &&
        item.user_id !== currentUserId
    );

    const isMine = myFranchise === franchise.code;
    const unavailable = Boolean(owner);

    const button = document.createElement("button");

    button.type = "button";
    button.className = "franchise-option";

    if (isMine) button.classList.add("selected");

    button.disabled =
      unavailable ||
      currentRoom.status !== "lobby";

    const statusText = owner
      ? `Owned by ${escapeHTML(owner.owner_name)}`
      : isMine
        ? "YOUR FRANCHISE"
        : "AVAILABLE";

    button.innerHTML = `
      <span class="franchise-initials">${franchise.code}</span>
      <span class="franchise-details">
        <strong>${franchise.name}</strong>
        <small>${statusText}</small>
      </span>
    `;

    button.addEventListener("click", () => {
      selectFranchise(franchise.code);
    });

    grid.appendChild(button);
  });

  const status = document.getElementById("franchiseSelectionStatus");

  status.textContent = myFranchise
    ? `Your selected franchise: ${myFranchise} – ${getFranchiseName(myFranchise)}`
    : "Select an available franchise to continue.";
}

/* =========================================
   SELECT FRANCHISE
========================================= */

async function selectFranchise(code) {
  try {
    const { error } = await supabaseClient.rpc(
      "select_crichammer_franchise",
      {
        p_room_id: currentRoom.room_id,
        p_franchise_code: code
      }
    );

    if (error) throw error;

    showToast(`${code} selected successfully!`);

    await refreshParticipants();

  } catch (error) {
    console.error("FRANCHISE SELECTION ERROR:", error);
    showToast(error.message || "Unable to select franchise.");
    await refreshParticipants();
  }
}

/* =========================================
   RENDER PARTICIPANTS
========================================= */


function renderParticipants() {
  const list = document.getElementById("participantList");

  const activeParticipants = participants.filter(
    participant => !participant.left_at
  );

  document.getElementById("lobbyParticipantCount").textContent =
    activeParticipants.length;

  document.getElementById("participantCountSmall").textContent =
    activeParticipants.length;

  if (activeParticipants.length === 0) {
    list.innerHTML = '<div class="lobby-empty">Waiting for participants...</div>';
    return;
  }

  list.innerHTML = activeParticipants.map(participant => {
    const isMe = participant.user_id === currentUserId;

    const ownerName = escapeHTML(participant.owner_name);
    const team = participant.franchise_code
      ? escapeHTML(participant.franchise_code)
      : "No franchise selected";

    const role = participant.is_host ? "HOST" : "PARTICIPANT";

    const status = participant.is_ready
      ? '<span class="participant-status ready">● READY</span>'
      : '<span class="participant-status waiting">● WAITING</span>';

    const kickButton =
      currentRoom?.is_host && !isMe
        ? `<button type="button"
             class="kick-participant-btn"
             data-kick-id="${participant.id}"
             data-kick-name="${escapeHTML(participant.owner_name)}">
             KICK
           </button>`
        : "";

    return `
      <div class="participant-item">
        <div class="participant-owner">
          <strong>${ownerName}${isMe ? " (YOU)" : ""}</strong>
          <small>${team} · ${role}</small>
        </div>
        <div class="participant-actions">
          ${status}
          ${kickButton}
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-kick-id]").forEach(button => {
    button.addEventListener("click", () => {
      kickParticipant(
        button.dataset.kickId,
        button.dataset.kickName
      );
    });
  });
}


/* =========================================
   READY / UNREADY
========================================= */

async function updateReadyButton() {
  const button = document.getElementById("readyBtn");

  const me = participants.find(
    item => item.user_id === currentUserId
  );

  if (!me || !me.franchise_code || currentRoom.status !== "lobby") {
    button.disabled = true;
    button.classList.remove("is-ready");
    button.innerHTML = 'I\'M READY <span>→</span>';
    return;
  }

  button.disabled = false;

  if (me.is_ready) {
    button.classList.add("is-ready");
    button.innerHTML = 'I\'M READY ✓ <span>↻</span>';
  } else {
    button.classList.remove("is-ready");
    button.innerHTML = 'I\'M READY <span>→</span>';
  }
}

document.getElementById("readyBtn").addEventListener("click", async () => {
  const me = participants.find(
    item => item.user_id === currentUserId
  );

  if (!me) return;

  try {
    const { error } = await supabaseClient.rpc(
      "set_crichammer_ready",
      {
        p_room_id: currentRoom.room_id,
        p_is_ready: !me.is_ready
      }
    );

    if (error) throw error;

    showToast(
      !me.is_ready
        ? "You're ready for the auction!"
        : "Your status is now waiting."
    );

    await refreshParticipants();

  } catch (error) {
    console.error("READY STATUS ERROR:", error);
    showToast(error.message || "Unable to update readiness.");
  }
});

/* =========================================
   HOST START CONTROL
========================================= */

function updateStartButton() {
  const button = document.getElementById("startAuctionBtn");
  const note = document.getElementById("hostOnlyNote");

  const allReady =
    participants.length >= 2 &&
    participants.every(item => item.franchise_code && item.is_ready);

  button.disabled =
    !currentRoom?.is_host ||
    currentRoom?.status !== "lobby" ||
    !allReady;

  if (currentRoom?.is_host) {
    note.textContent = allReady
      ? "All owners are ready. Start the auction when everyone is set."
      : "At least two participants must join, select franchises and mark ready.";

    button.innerHTML = 'START AUCTION <span>→</span>';
  } else {
    note.textContent = "Waiting for the host to start the auction.";
    button.innerHTML = "HOST CONTROLS AUCTION";
  }
}

/* =========================================
   AUCTION ENGINE - HELPERS
========================================= */

function formatLakhs(value) {
  const amount = Number(value || 0);

  if (amount >= 100) {
    return `₹${(amount / 100).toFixed(2)} Cr`;
  }

  return `₹${amount.toLocaleString("en-IN")} L`;
}

function getMyAuctionParticipant() {
  return participants.find(
    item => item.user_id === currentUserId
  ) || null;
}

async function refreshMySquad(state) {
  if (!currentRoom?.room_id || !state) return;

  const roomId = currentRoom.room_id;
  const soldCount = Number(state.queue_progress?.sold || 0);

  // Reset the cache when entering another room.
  if (mySquadRoomId !== roomId) {
    mySquadRoomId = roomId;
    mySquadData = null;
    mySquadLastSoldCount = -1;
  }

  // Only refresh when a player has been sold,
  // or when the squad has not loaded yet.
  if (
    mySquadData &&
    mySquadLastSoldCount === soldCount
  ) {
    return;
  }

  if (mySquadLoadInProgress) return;

  mySquadLoadInProgress = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "get_crichammer_my_squad",
      {
        p_room_id: roomId
      }
    );

    if (error) throw error;

    // Avoid applying an old room response.
    if (currentRoom?.room_id !== roomId) return;

    mySquadData = data;
    mySquadLastSoldCount = soldCount;

    renderMySquad(state);

  } catch (error) {
    console.error("MY SQUAD ERROR:", error);

  } finally {
    mySquadLoadInProgress = false;
  }
}


function renderMySquad(state) {
  const title = document.getElementById("mySquadTitle");
  const summary = document.getElementById("mySquadSummary");
  const playerList = document.getElementById("mySquadPlayers");

  if (!title || !summary || !playerList) return;

  if (!mySquadData) {
    playerList.innerHTML =
      '<div class="lobby-empty">Loading your squad...</div>';
    return;
  }

  const players = mySquadData.players || [];

  const myTeam = (state.participants || []).find(
    team => team.participant_id === mySquadData.participant_id
  );

  const totalPlayers = players.length;

  const overseasCount = players.filter(
    player => player.is_overseas
  ).length;

  const roleCounts = {
    batters: 0,
    bowlers: 0,
    allRounders: 0,
    wicketKeepers: 0
  };

  players.forEach(player => {
    const role = String(player.role || "").toLowerCase();

    if (role.includes("wicket")) {
      roleCounts.wicketKeepers++;
    } else if (role.includes("all")) {
      roleCounts.allRounders++;
    } else if (role.includes("bowl")) {
      roleCounts.bowlers++;
    } else {
      roleCounts.batters++;
    }
  });

  const totalPurse = Number(currentRoom.purse || 0) * 100;

  const spent = Number(myTeam?.spent_lakhs || 0);

  const remainingPurse = totalPurse - spent;

  title.textContent =
    `${mySquadData.franchise_code || "MY"} · MY SQUAD`;

  summary.innerHTML = `
    <div class="my-squad-overview">
      <div>
        <span>PLAYERS</span>
        <strong>${totalPlayers}/25</strong>
      </div>

      <div>
        <span>OVERSEAS</span>
        <strong>${overseasCount}/8</strong>
      </div>

      <div>
        <span>PURSE LEFT</span>
        <strong>${formatLakhs(remainingPurse)}</strong>
      </div>
    </div>

    <div class="my-squad-role-grid">
      <div>
        <span>BATTERS</span>
        <strong>${roleCounts.batters}</strong>
      </div>

      <div>
        <span>BOWLERS</span>
        <strong>${roleCounts.bowlers}</strong>
      </div>

      <div>
        <span>ALL ROUNDERS</span>
        <strong>${roleCounts.allRounders}</strong>
      </div>

      <div>
        <span>WICKET KEEPERS</span>
        <strong>${roleCounts.wicketKeepers}</strong>
      </div>
    </div>
  `;

  if (players.length === 0) {
    playerList.innerHTML = `
      <div class="my-squad-empty">
        <strong>No players purchased yet.</strong>
        <span>Your players will appear here automatically when you win bids.</span>
      </div>
    `;
    return;
  }

  playerList.innerHTML = players.map(player => `
    <div class="my-squad-player">

      <div class="my-squad-player-info">
        <strong>${escapeHTML(player.player_name)}</strong>

        <span>
          ${escapeHTML(player.role || "Player")}
          · ${escapeHTML(player.country || "Unknown")}
        </span>

        <small>
          ${player.is_overseas ? "OVERSEAS" : "INDIAN"}
          · JERSEY ${escapeHTML(player.jersey_no ?? "—")}
        </small>
      </div>

      <div class="my-squad-player-price">
        ${formatLakhs(player.purchase_price_lakhs)}
      </div>

    </div>
  `).join("");
}

function stopAuctionPolling() {
  if (auctionPollInterval) {
    clearInterval(auctionPollInterval);
  }

  auctionPollInterval = null;
}

function startAuctionPolling() {
  stopAuctionPolling();

  loadAuctionState();

  auctionPollInterval = setInterval(
    loadAuctionState,
    850
  );
}

/* =========================================
   LOAD LIVE AUCTION STATE
========================================= */

async function loadAuctionState() {
  if (!currentRoom?.room_id || auctionStateInProgress) return;

  auctionStateInProgress = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "get_crichammer_auction_state",
      {
        p_room_id: currentRoom.room_id
      }
    );

    if (error) throw error;

    detectAuctionPlayerOutcome(auctionState, data);
if (
  data.status === "completed" &&
  data.fully_completed &&
  auctionState?.status !== "completed"
) {
  playAuctionSound("complete");
}
auctionState = data;

renderAuctionState(data);

    refreshMySquad(data);

    if (
      data.status === "auction" &&
      !data.paused &&
      Number(data.remaining_seconds) <= 0
    ) {
      await advanceExpiredPlayer();
    }

  } catch (error) {
    console.error("AUCTION STATE ERROR:", error);

    if (!auctionState) {
      showToast(error.message || "Unable to load auction state.");
    }

  } finally {
    auctionStateInProgress = false;
  }
}

/* =========================================
   AUTOMATIC PLAYER ADVANCE
========================================= */

async function advanceExpiredPlayer() {
  if (auctionAdvanceInProgress || !currentRoom?.room_id) return;

  auctionAdvanceInProgress = true;

  try {
    const { error } = await supabaseClient.rpc(
      "advance_crichammer_auction",
      {
        p_room_id: currentRoom.room_id
      }
    );

    if (
      error &&
      !/timer has not expired|auction is not active|auction is paused/i.test(error.message)
    ) {
      console.warn("AUCTION ADVANCE:", error.message);
    }

    await loadAuctionStateAfterAdvance();

  } finally {
    auctionAdvanceInProgress = false;
  }
}

async function loadAuctionStateAfterAdvance() {
  const { data, error } = await supabaseClient.rpc(
    "get_crichammer_auction_state",
    {
      p_room_id: currentRoom.room_id
    }
  );

  if (error) throw error;

  detectAuctionPlayerOutcome(auctionState, data);
if (
  completed &&
  state.fully_completed &&
  !auctionState?.fully_completed
) {
  playAuctionSound("complete");
}
auctionState = data;

renderAuctionState(data);
}

/* =========================================
   RENDER LIVE AUCTION
========================================= */

function renderAuctionState(state) {
  if (!state) return;

  showAuctionScreen();

  const accelerated = Boolean(state.accelerated);
const current = state.current_player;

const currentBidAmount =
  Number(state.current_bid_lakhs || 0);

const duration = accelerated
  ? 5
  : currentBidAmount > 0
    ? 10
    : 15;

  const remaining = Math.max(
    0,
    Number(state.remaining_seconds || 0)
  );
  /* Final countdown sound */
if (current) {
  if (lastCountdownPlayer !== current.player_name) {
    lastCountdownPlayer = current.player_name;
    lastCountdownSecond = null;
  }

  const countdownSecond = Math.ceil(remaining);

  if (
    countdownSecond > 0 &&
    countdownSecond <= 3 &&
    countdownSecond !== lastCountdownSecond
  ) {
    lastCountdownSecond = countdownSecond;
    playAuctionSound("tick");
  }
}

  const paused = Boolean(state.paused);
  const completed = state.status === "completed";
  const activeTeams = (state.participants || []).filter(
  team => team.is_active !== false
);

const incompleteTeams = activeTeams.filter(
  team => Number(team.squad_count || 0) < 18
);

const minimumSquadMet =
  activeTeams.length > 0 && incompleteTeams.length === 0;

const allTeamsFull =
  activeTeams.length > 0 &&
  activeTeams.every(team => Number(team.squad_count || 0) >= 25);

const fullyCompleted =
  completed &&
  minimumSquadMet &&
  (
    Boolean(state.fully_completed) ||
    accelerated ||
    allTeamsFull
  );

  document.getElementById("auctionRoomLabel").textContent =
    `ROOM ${currentRoom.room_code || "------"} · ${state.auction_type.toUpperCase()} AUCTION`;

  document.getElementById("auctionModeLabel").textContent =
  accelerated
    ? "ACCELERATED AUCTION · 5 SECOND TIMER"
    : "MAIN AUCTION · 15s OPENING · 10s AFTER EACH BID";

  const liveStatus = document.getElementById("auctionLiveStatus");

  liveStatus.textContent = fullyCompleted
  ? "● AUCTION COMPLETE"
  : completed
    ? "● ROUND COMPLETE"
    : paused
      ? "Ⅱ PAUSED"
      : "● LIVE";

  liveStatus.classList.toggle("paused", paused || completed);

  const pauseButton =
  document.getElementById("pauseAuctionBtn");

const skipButton =
  document.getElementById("skipCurrentPlayerBtn");

const endButton =
  document.getElementById("endAuctionBtn");

const isHost = Boolean(currentRoom.is_host);
const currentBid = Number(state.current_bid_lakhs || 0);

pauseButton.hidden = !isHost || completed;

pauseButton.textContent = paused
  ? "RESUME AUCTION"
  : "PAUSE AUCTION";

/* Host can skip only when nobody has bid */
skipButton.hidden =
  !isHost ||
  completed ||
  paused ||
  !current ||
  currentBid > 0;

/* Host can end once every active franchise has 18 players */
endButton.hidden =
  !isHost ||
  fullyCompleted ||
  !minimumSquadMet;

/* Update button label */
endButton.textContent = "END AUCTION";

  const resultsButton = document.getElementById("viewFinalResultsBtn");

if (resultsButton) {
  resultsButton.hidden = !fullyCompleted;
}  
  /* Auction progress */
  const progress = state.queue_progress || {};

  document.getElementById("auctionProgressCount").textContent =
    `${Number(progress.total || 0) - Number(progress.waiting || 0)} / ${progress.total || 0}`;

  document.getElementById("auctionSoldCount").textContent =
    progress.sold || 0;

  document.getElementById("auctionUnsoldCount").textContent =
    progress.unsold || 0;

  document.getElementById("auctionWaitingCount").textContent =
    progress.waiting || 0;
  

/* Completion screen */

const completedPanel =
  document.getElementById("auctionCompletedPanel");

const mainGrid =
  document.getElementById("auctionMainGrid");

const completedTitle =
  document.getElementById("auctionCompletedTitle");

const completedText =
  document.getElementById("auctionCompletedText");

const acceleratedButton =
  document.getElementById("startAcceleratedBtn");

completedPanel.hidden = !completed;
mainGrid.hidden = completed;
if (
  completed &&
  state.fully_completed &&
  !auctionState?.fully_completed
) {
  playAuctionSound("complete");
}

if (completed) {
  if (fullyCompleted) {
    completedTitle.textContent = "AUCTION COMPLETED";

    completedText.textContent =
      "All active franchises have reached the mandatory 18-player minimum. Your team can now finalise its Playing XI.";

  } else if (incompleteTeams.length > 0) {
    completedTitle.textContent = "SQUAD REQUIREMENTS NOT MET";

    const teamMessages = incompleteTeams.map(team => {
      const needed = Math.max(
        0,
        18 - Number(team.squad_count || 0)
      );

      return `${team.franchise_code} (${team.owner_name}) needs ${needed} more player(s)`;
    });

    completedText.textContent =
      teamMessages.join(" • ") +
      (
        Number(progress.unsold || 0) > 0
          ? ". The host can start another accelerated auction."
          : ". No unsold players remain."
      );

  } else {
    completedTitle.textContent = accelerated
      ? "ACCELERATED ROUND FINISHED"
      : "MAIN AUCTION ROUND FINISHED";

    completedText.textContent =
      Number(progress.unsold || 0) > 0
        ? "All active franchises have met the 18-player minimum. The host can run another accelerated round."
        : "All active franchises have met the mandatory 18-player minimum.";
  }

  acceleratedButton.hidden =
    !currentRoom.is_host ||
    fullyCompleted ||
    Number(progress.unsold || 0) === 0;

  const teamPanel =
    document.getElementById("teamManagementPanel");

  if (teamPanel) {
    teamPanel.hidden = !fullyCompleted;
  }

  if (fullyCompleted) {
    loadTeamManagement();
  }
  

  return;
}

  if (!current) return;

  /* Player identity */

  document.getElementById("auctionPlayerName").textContent =
    current.player_name || "Unknown player";

  document.getElementById("auctionPlayerMeta").textContent =
    `${current.country || "Country unavailable"} · Jersey ${current.jersey_no ?? "—"} · ${current.is_overseas ? "OVERSEAS" : "INDIAN PLAYER"}`;

  document.getElementById("auctionPlayerMonogram").textContent =
    String(current.player_name || "CH")
      .split(/\s+/)
      .slice(0, 2)
      .map(x => x[0])
      .join("")
      .toUpperCase();

  document.getElementById("auctionPlayerRole").textContent =
    current.role || "PLAYER";

  /* Player statistics */

  const facts = [
    ["IPL MATCHES", current.ipl_matches],
    ["IPL RUNS", current.ipl_runs],
    ["BATTING AVG", current.batting_average],
    ["STRIKE RATE", current.strike_rate],
    ["IPL WICKETS", current.ipl_wickets],
    ["ECONOMY", current.economy],
    ["BOWLING AVG", current.bowling_average],
    ["BATTING HAND", current.batting_hand]
  ];

  document.getElementById("auctionPlayerFacts").innerHTML =
    facts.map(([label, value]) => `
      <div class="auction-fact">
        <span>${escapeHTML(label)}</span>
        <strong>
          ${value === null || value === undefined || value === ""
            ? "—"
            : escapeHTML(value)}
        </strong>
      </div>
    `).join("");

  /* Price and timer */

  document.getElementById("auctionBasePrice").textContent =
    formatLakhs(current.base_price_lakhs);

  document.getElementById("auctionCurrentBid").textContent =
    Number(state.current_bid_lakhs || 0) > 0
      ? formatLakhs(state.current_bid_lakhs)
      : "NO BIDS";

  const timerElement =
    document.getElementById("auctionTimer");

  timerElement.textContent =
    String(remaining).padStart(2, "0");

  timerElement.classList.toggle(
    "warning",
    remaining <= 10 && remaining > 5
  );

  timerElement.classList.toggle(
    "danger",
    remaining <= 5
  );

  document.getElementById("auctionTimerMode").textContent =
  accelerated
    ? `5 SECOND TIMER${paused ? " · PAUSED" : ""}`
    : `15s OPENING / 10s AFTER BID${paused ? " · PAUSED" : ""}`;

  document.getElementById("auctionTimerBar").style.width =
    `${Math.max(0, Math.min(100, remaining / duration * 100))}%`;

  /* Highest bidder */

  const highest = state.highest_bidder;

  document.getElementById("auctionHighestBidder").textContent =
    highest
      ? `HIGHEST BIDDER · ${highest.franchise_code} — ${highest.owner_name}`
      : "NO BIDS YET · PLAYER WILL BE UNSOLD AT 00:00";

  /* Calculate next bid */

    const myParticipant = getMyAuctionParticipant();

  const myActiveParticipant =
    myParticipant && !myParticipant.left_at
      ? myParticipant
      : null;

    const myTeam = (state.participants || []).find(
    x => x.participant_id === myActiveParticipant?.id
  );

  let nextBid = Number(current.base_price_lakhs || 0);

  if (Number(state.current_bid_lakhs || 0) > 0) {
    nextBid =
      Number(state.current_bid_lakhs) +
      (Number(state.current_bid_lakhs) < 100 ? 10 : 25);
  }

  document.getElementById("nextBidAmount").textContent =
    formatLakhs(nextBid);

  /* Bid eligibility */

  const cannotBid =
    !myTeam ||
    paused ||
    remaining <= 0 ||
    completed ||
    Number(myTeam.squad_count) >= 25 ||
    (
      current.is_overseas &&
      Number(myTeam.overseas_count) >= 8
    ) ||
    (
      Number(myTeam.spent_lakhs) + nextBid >
      Number(currentRoom.purse) * 100
    ) ||
    highest?.participant_id === myActiveParticipant?.id;

  document.getElementById("placeBidBtn").disabled =
    Boolean(cannotBid);

  document.getElementById("auctionBidHint").textContent =
    paused
      ? "Bidding is paused by the host."
      : highest?.participant_id === myParticipant?.id
        ? "You are currently the highest bidder."
        : !myTeam
          ? "Your franchise information is unavailable."
          : "Each valid bid resets the timer.";

  /* Franchise list */

  
  document.getElementById("auctionTeamList").innerHTML =
    (state.participants || []).map(team => {
      const purseLeft =
        Number(currentRoom.purse) * 100 -
        Number(team.spent_lakhs || 0);

      const abandoned = team.is_active === false;

      const kickButton =
        currentRoom.is_host && team.is_active !== false &&
        team.participant_id !== getMyAuctionParticipant()?.id
          ? `<button type="button"
               class="kick-participant-btn auction-kick-btn"
               data-kick-id="${team.participant_id}"
               data-kick-name="${escapeHTML(team.owner_name)}">
               KICK
             </button>`
          : "";

      return `
        <div class="auction-team-row ${abandoned ? "abandoned-team" : ""}">
          <div class="auction-team-code">
            ${escapeHTML(team.franchise_code || "—")}
          </div>

          <div>
            <div class="auction-team-name">
              ${escapeHTML(team.owner_name)}
              ${team.is_host ? " · HOST" : ""}
            </div>

            <div class="auction-team-meta">
              ${team.squad_count}/25 players ·
              ${team.overseas_count}/8 overseas
            </div>

            ${abandoned
              ? '<div class="abandoned-label">PARTICIPANT LEFT · FRANCHISE PRESERVED</div>'
              : ""}
          </div>

          <div class="auction-team-purse">
            ${formatLakhs(purseLeft)}
            <div class="auction-team-meta">LEFT</div>
          </div>

          ${kickButton}
        </div>
      `;
    }).join("") ||
    '<div class="lobby-empty">No franchise data.</div>';

  document.querySelectorAll("#auctionTeamList [data-kick-id]")
    .forEach(button => {
      button.addEventListener("click", () => {
        kickParticipant(
          button.dataset.kickId,
          button.dataset.kickName
        );
      });
    });

  
  /* Bid history */

  const history = state.current_player_bid_history || [];

  document.getElementById("auctionBidHistory").innerHTML =
    history.length
      ? history.map(bid => `
          <div class="auction-history-item ${bid.is_voided ? "voided-bid" : ""}">
            <div>
              <strong>
                ${escapeHTML(bid.franchise_code)}
              </strong>

              <small>
                ${escapeHTML(bid.owner_name)}
              </small>

              ${bid.is_voided
                ? '<small class="voided-bid-label">WITHDRAWN · PARTICIPANT LEFT</small>'
                : ""}
            </div>

            <span>${formatLakhs(bid.bid_amount_lakhs)}</span>
          </div>
        `).join("")
      : '<div class="lobby-empty">No bids yet.</div>';
              }

/* =========================================
   SKIP CURRENT PLAYER
========================================= */

async function skipCurrentAuctionPlayer() {
  if (!currentRoom?.is_host) return;

  const button = document.getElementById("skipCurrentPlayerBtn");

  button.disabled = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "skip_crichammer_player",
      {
        p_room_id: currentRoom.room_id
      }
    );

    if (error) throw error;

    playAuctionSound("skip");
showToast("Player skipped. Moving to the next player.");

  } catch (error) {
    showToast(error.message || "Unable to skip this player.");

  } finally {
    button.disabled = false;
  }
}


/* =========================================
   END AUCTION MANUALLY
========================================= */

async function endCurrentAuction() {
  if (!currentRoom?.is_host) return;

  const confirmed = confirm(
    "Are you sure you want to end the auction?\n\n" +
    "All active franchises have reached the mandatory 18-player minimum. " +
    "Any remaining players will be marked unsold."
  );

  if (!confirmed) return;

  const button = document.getElementById("endAuctionBtn");

  button.disabled = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "end_crichammer_auction",
      {
        p_room_id: currentRoom.room_id
      }
    );

    if (error) throw error;

    showToast(
      data?.message || "Auction successfully completed!"
    );

  } catch (error) {
    showToast(error.message || "Unable to end the auction.");

  } finally {
    button.disabled = false;
  }
}

/* =========================================
   START MAIN AUCTION
========================================= */

async function startAuctionFromLobby() {
  const button = document.getElementById("startAuctionBtn");

  button.disabled = true;

  try {
    const { data, error } = await supabaseClient.rpc(
      "start_crichammer_auction",
      {
        p_room_id: currentRoom.room_id
      }
    );

    if (error) throw error;

    showToast(
      `Auction started · ${data.player_count} players in the queue.`
    );

    currentRoom.status = "auction";

    showAuctionScreen();

    startAuctionPolling();

  } catch (error) {
    showToast(error.message || "Unable to start auction.");

    await refreshParticipants();

  } finally {
    updateStartButton();
  }
}

document.getElementById("startAuctionBtn").addEventListener(
  "click",
  startAuctionFromLobby
);

/* =========================================
   PLACE BID
========================================= */

document.getElementById("placeBidBtn").addEventListener(
  "click",
  async () => {
    if (!auctionState || !auctionState.current_player) return;

    const current = auctionState.current_player;

    const currentBid =
      Number(auctionState.current_bid_lakhs || 0);

    const amount =
      currentBid > 0
        ? currentBid + (currentBid < 100 ? 10 : 25)
        : Number(current.base_price_lakhs);

    const button =
      document.getElementById("placeBidBtn");

    button.disabled = true;

    try {
      const { error } = await supabaseClient.rpc(
        "place_crichammer_bid",
        {
          p_room_id: currentRoom.room_id,
          p_bid_amount_lakhs: amount
        }
      );

      if (error) throw error;

playAuctionSound("bid");

button.classList.remove("bid-confirmed");
void button.offsetWidth;
button.classList.add("bid-confirmed");

showToast("BID ACCEPTED!");

await loadAuctionState();

    } catch (error) {
      showToast(error.message || "Bid could not be placed.");

      await loadAuctionState();
    }
  }
);

/* =========================================
   PAUSE / RESUME AUCTION
========================================= */

document.getElementById("pauseAuctionBtn").addEventListener(
  "click",
  async () => {
    const paused = Boolean(auctionState?.paused);

    try {
      const { error } = await supabaseClient.rpc(
        paused
          ? "resume_crichammer_auction"
          : "pause_crichammer_auction",
        {
          p_room_id: currentRoom.room_id
        }
      );

      if (error) throw error;

      await loadAuctionState();
      playAuctionSound(paused ? "resume" : "pause");

    } catch (error) {
      showToast(error.message || "Unable to update auction timer.");
    }
  }
);

/* =========================================
   ACCELERATED AUCTION
========================================= */

document.getElementById("startAcceleratedBtn").addEventListener(
  "click",
  async () => {
    const button =
      document.getElementById("startAcceleratedBtn");

    button.disabled = true;

    try {
      const { data, error } = await supabaseClient.rpc(
        "start_crichammer_accelerated_auction",
        {
          p_room_id: currentRoom.room_id
        }
      );

      if (error) throw error;

      showToast(
        `Accelerated auction started · ${data.player_count} unsold players.`
      );

      currentRoom.status = "auction";

      startAuctionPolling();

    } catch (error) {
      showToast(error.message || "Unable to start accelerated auction.");

    } finally {
      button.disabled = false;
    }
  }
);

/* =========================================
   COPY ROOM CODE
========================================= */

document.getElementById("copyRoomCodeBtn").addEventListener(
  "click",
  async () => {
    try {
      await navigator.clipboard.writeText(currentRoom.room_code);

      showToast("Room code copied!");

    } catch {
      showToast(`Room code: ${currentRoom.room_code}`);
    }
  }
);

/* =========================================
   REALTIME UPDATES
========================================= */

function setupRealtime() {
  if (roomChannel) {
    supabaseClient.removeChannel(roomChannel);
  }

  roomChannel = supabaseClient
    .channel(`crichammer-room-${currentRoom.room_id}`)

    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "participants",
        filter: `room_id=eq.${currentRoom.room_id}`
      },
      async () => {
        await refreshParticipants();
      }
    )

    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "rooms",
        filter: `id=eq.${currentRoom.room_id}`
      },
      async payload => {
        currentRoom = {
          ...currentRoom,
          ...payload.new
        };
                currentRoom.is_host =
          payload.new.host_user_id === currentUserId;

        if (currentRoom.status === "auction") {
          await loadAuctionState();
        }

        if (payload.new.status !== "lobby") {
          if (auctionScreen.hidden) {
            showAuctionScreen();
            startAuctionPolling();
          }
        }
      }
    )

    .subscribe(status => {
      console.log("CRICHAMMER REALTIME:", status);
    });
}

/* =========================================
   ROOM CODE INPUT
========================================= */

document.getElementById("roomCode").addEventListener(
  "input",
  event => {
    event.target.value = event.target.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
  }
);

/* =========================================
   APPLICATION INITIALISATION
========================================= */

async function initialiseCricHammer() {
  try {
    const { error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    console.log("CRICHAMMER SUPABASE CONNECTION READY.");

    const savedRoom = localStorage.getItem(
      "crichammer_current_room"
    );

    if (savedRoom) {
      try {
        await loadLobby(JSON.parse(savedRoom));

      } catch (error) {
        console.error("SAVED ROOM RESTORE ERROR:", error);

        localStorage.removeItem("crichammer_current_room");

        showHomeScreen();
      }

    } else {
      showHomeScreen();
    }

  } catch (error) {
    console.error("SUPABASE INITIALISATION ERROR:", error);

    showToast("Database connection failed. Check your connection.");
  }
}

initialiseCricHammer();

console.log("CRICHAMMER APPLICATION LOADED.");

/* =========================================
   CRICHAMMER TEAM MANAGEMENT
========================================= */

async function loadTeamManagement() {
  if (!currentRoom?.room_id || teamManagementLoading) return;

  const roomId = currentRoom.room_id;

  if (teamManagementLoaded && teamManagementRoomId === roomId) {
    renderTeamManagement();
    return;
  }

  teamManagementLoading = true;

  const panel = document.getElementById("teamManagementPanel");
  if (panel) panel.hidden = false;

  try {
    const [squadResult, xiResult] = await Promise.all([
      supabaseClient.rpc("get_crichammer_my_squad", {
        p_room_id: roomId
      }),
      supabaseClient.rpc("get_crichammer_my_playing_xi", {
        p_room_id: roomId
      })
    ]);

    if (squadResult.error) throw squadResult.error;
    if (xiResult.error) throw xiResult.error;

    if (currentRoom?.room_id !== roomId) return;

    mySquadData = squadResult.data || {};
    teamManagementSquad = mySquadData.players || [];
    teamManagementSavedXI = xiResult.data?.players || [];
    teamManagementCaptain =
    teamManagementSavedXI.find(p => p.is_captain)?.squad_player_id || "";

    teamManagementViceCaptain =
    teamManagementSavedXI.find(p => p.is_vice_captain)?.squad_player_id || "";

    teamManagementWicketkeeper =
    teamManagementSavedXI.find(p => p.is_wicketkeeper)?.squad_player_id || "";
    teamManagementSelected = teamManagementSavedXI.map(
      player => player.squad_player_id
    );

    teamManagementRoomId = roomId;
    teamManagementLoaded = true;

    renderTeamManagement();

  } catch (error) {
    console.error("TEAM MANAGEMENT:", error);

    const list = document.getElementById("xiPlayerList");
    if (list) {
      list.textContent = error.message || "Unable to load your squad.";
    }

  } finally {
    teamManagementLoading = false;
  }
}


function togglePlayingXIPlayer(playerId, checked) {
  if (checked) {
    if (teamManagementSelected.length >= 11) {
      showToast("You can select only 11 players.");
      renderTeamManagement();
      return;
    }

    const player = teamManagementSquad.find(
      p => p.squad_player_id === playerId
    );

    const overseasCount = teamManagementSelected.filter(id =>
      teamManagementSquad.find(
        p => p.squad_player_id === id
      )?.is_overseas
    ).length;

    if (player?.is_overseas && overseasCount >= 4) {
      showToast("Maximum 4 overseas players allowed.");
      renderTeamManagement();
      return;
    }

    teamManagementSelected.push(playerId);

  } else {
    teamManagementSelected = teamManagementSelected.filter(
  id => id !== playerId
);

if (teamManagementCaptain === playerId) teamManagementCaptain = "";
if (teamManagementViceCaptain === playerId) teamManagementViceCaptain = "";
if (teamManagementWicketkeeper === playerId) teamManagementWicketkeeper = "";
  }

  renderTeamManagement();
}


function renderTeamManagement() {
  const panel = document.getElementById("teamManagementPanel");
  const list = document.getElementById("xiPlayerList");

  if (!panel || !list) return;

  panel.hidden = false;

  const players = teamManagementSquad;
  const selected = players.filter(player =>
    teamManagementSelected.includes(player.squad_player_id)
  );

  const bench = players.filter(player =>
    !teamManagementSelected.includes(player.squad_player_id)
  );

  const overseas = selected.filter(player => player.is_overseas).length;

  const myParticipant = getMyAuctionParticipant();

const franchiseCode =
  mySquadData?.franchise_code ||
  myParticipant?.franchise_code ||
  "MY";

const ownerName =
  myParticipant?.owner_name || "";

document.getElementById("teamManagementTitle").textContent =
  `${franchiseCode} · ${ownerName} · TEAM MANAGEMENT`;

  document.getElementById("xiSelectedCount").textContent =
    `${selected.length}/11`;

  document.getElementById("xiOverseasCount").textContent =
    `${overseas}/4`;

  document.getElementById("xiBenchCount").textContent =
    bench.length;

  list.innerHTML = players.map(player => {
    const id = player.squad_player_id;
    const checked = teamManagementSelected.includes(id);

    return `
      <label class="xi-player-row ${checked ? "xi-player-selected" : ""}">
        <input
          type="checkbox"
          value="${escapeHTML(id)}"
          ${checked ? "checked" : ""}
          onchange="togglePlayingXIPlayer(this.value, this.checked)"
        >

        <span class="xi-player-details">
          <strong>${escapeHTML(player.player_name)}</strong>
          <small>
            ${escapeHTML(player.role || "Player")}
            · ${escapeHTML(player.country || "Unknown")}
            · ${player.is_overseas ? "OVERSEAS" : "INDIAN"}
          </small>
        </span>

        <span class="xi-player-price">
          ${formatLakhs(player.purchase_price_lakhs)}
        </span>
      </label>
    `;
  }).join("") || "<p>No players in your squad.</p>";

  const captain = document.getElementById("xiCaptain");
  const viceCaptain = document.getElementById("xiViceCaptain");
  const wicketkeeper = document.getElementById("xiWicketkeeper");

  const previousCaptain = captain.value ||
    teamManagementSavedXI.find(p => p.is_captain)?.squad_player_id || "";

  const previousVice = viceCaptain.value ||
    teamManagementSavedXI.find(p => p.is_vice_captain)?.squad_player_id || "";

  const previousKeeper = wicketkeeper.value ||
    teamManagementSavedXI.find(p => p.is_wicketkeeper)?.squad_player_id || "";

  function optionsFor(playerList, selectedId, placeholder) {
    return `<option value="">${placeholder}</option>` +
      playerList.map(player => `
        <option value="${escapeHTML(player.squad_player_id)}"
          ${selectedId === player.squad_player_id ? "selected" : ""}>
          ${escapeHTML(player.player_name)}
        </option>
      `).join("");
  }

  captain.innerHTML = optionsFor(selected, previousCaptain, "Select Captain");
  viceCaptain.innerHTML = optionsFor(selected, previousVice, "Select Vice-Captain");

  const keepers = selected.filter(player =>
    String(player.role || "").toLowerCase().includes("wicket")
  );

  wicketkeeper.innerHTML = optionsFor(
    keepers,
    previousKeeper,
    "Select Wicketkeeper"
  );

  document.getElementById("savePlayingXIBtn").disabled =
    selected.length !== 11;

  updateTeamManagementValidation();

  document.getElementById("xiBenchList").innerHTML =
    bench.map(player => `
      <div class="xi-bench-player">
        <strong>${escapeHTML(player.player_name)}</strong>
        <span>${escapeHTML(player.role || "Player")}</span>
      </div>
    `).join("") || "<p>No players remaining on the bench.</p>";
}
function updateTeamManagementValidation() {
  const selected = teamManagementSquad.filter(player =>
    teamManagementSelected.includes(player.squad_player_id)
  );

  const captain = document.getElementById("xiCaptain")?.value || "";
  const viceCaptain = document.getElementById("xiViceCaptain")?.value || "";
  const wicketkeeper = document.getElementById("xiWicketkeeper")?.value || "";

  const overseas = selected.filter(player => player.is_overseas).length;

  const button = document.getElementById("savePlayingXIBtn");
  const message = document.getElementById("xiSaveMessage");

  let error = "";

  if (selected.length !== 11) {
    error = `Select exactly 11 players. Currently selected: ${selected.length}.`;
  } else if (overseas > 4) {
    error = "Maximum 4 overseas players allowed.";
  } else if (!captain || !viceCaptain || !wicketkeeper) {
    error = "Select Captain, Vice-Captain and Wicketkeeper.";
  } else if (captain === viceCaptain) {
    error = "Captain and Vice-Captain must be different.";
  } else if (!teamManagementSelected.includes(captain) ||
             !teamManagementSelected.includes(viceCaptain)) {
    error = "Leadership selections must belong to your Playing XI.";
  } else if (!selected.some(player =>
    player.squad_player_id === wicketkeeper &&
    String(player.role || "").toLowerCase().includes("wicket")
  )) {
    error = "Choose a wicketkeeper from your Playing XI.";
  }

  if (message) message.textContent =
    error || "✓ Your Playing XI is ready to save.";

  if (button) button.disabled = Boolean(error);
}
document.getElementById("xiCaptain")?.addEventListener("change", event => {
  teamManagementCaptain = event.target.value;
  updateTeamManagementValidation();
});

document.getElementById("xiViceCaptain")?.addEventListener("change", event => {
  teamManagementViceCaptain = event.target.value;
  updateTeamManagementValidation();
});

document.getElementById("xiWicketkeeper")?.addEventListener("change", event => {
  teamManagementWicketkeeper = event.target.value;
  updateTeamManagementValidation();
});

async function saveMyPlayingXI() {
  const button = document.getElementById("savePlayingXIBtn");
  const message = document.getElementById("xiSaveMessage");

  const captain = document.getElementById("xiCaptain").value;
  const viceCaptain = document.getElementById("xiViceCaptain").value;
  const wicketkeeper = document.getElementById("xiWicketkeeper").value;

  if (teamManagementSelected.length !== 11) {
    showToast("Select exactly 11 players.");
    return;
  }

  if (!captain || !viceCaptain || !wicketkeeper) {
    showToast("Select Captain, Vice-Captain and Wicketkeeper.");
    return;
  }

  if (captain === viceCaptain) {
    showToast("Captain and Vice-Captain must be different.");
    return;
  }

  button.disabled = true;
  button.textContent = "SAVING...";

  try {
    const { data, error } = await supabaseClient.rpc(
      "save_crichammer_playing_xi",
      {
        p_room_id: currentRoom.room_id,
        p_squad_player_ids: teamManagementSelected,
        p_captain_squad_player_id: captain,
        p_vice_captain_squad_player_id: viceCaptain,
        p_wicketkeeper_squad_player_id: wicketkeeper
      }
    );

    if (error) throw error;

    teamManagementSavedXI = teamManagementSelected.map(id => ({
      squad_player_id: id,
      is_captain: id === captain,
      is_vice_captain: id === viceCaptain,
      is_wicketkeeper: id === wicketkeeper
    }));

    message.textContent = "✓ Playing XI saved successfully.";
    showToast("Playing XI saved successfully.");

    renderTeamManagement();

  } catch (error) {
    message.textContent = error.message || "Unable to save Playing XI.";
    showToast(error.message || "Unable to save Playing XI.");

  } finally {
  updateTeamManagementValidation();
  button.textContent = "SAVE PLAYING XI";
  }
}
/* =========================================
   CRICHAMMER FINAL AUCTION RESULTS
========================================= */

let auctionResultsData = null;
let auctionResultsLoading = false;


async function loadAuctionResults() {
  if (!currentRoom?.room_id || auctionResultsLoading) return;

  const roomId = currentRoom.room_id;
  const panel = document.getElementById("auctionResultsPanel");

  if (panel) {
    panel.hidden = false;
  }

  auctionResultsLoading = true;

  const overview = document.getElementById("resultsOverview");

  if (overview) {
    overview.textContent = "Loading final auction results...";
  }

  try {
    const { data, error } = await supabaseClient.rpc(
      "get_crichammer_auction_results",
      {
        p_room_id: roomId
      }
    );

    if (error) throw error;

    if (currentRoom?.room_id !== roomId) return;

    auctionResultsData = data;

    renderAuctionResults();

  } catch (error) {
    console.error("AUCTION RESULTS ERROR:", error);

    if (overview) {
      overview.textContent =
        error.message || "Unable to load auction results.";
    }

    showToast(error.message || "Unable to load auction results.");

  } finally {
    auctionResultsLoading = false;
  }
}


function renderAuctionResults() {
  if (!auctionResultsData) return;

  const result = auctionResultsData;

  const room = result.room || {};
  const franchises = result.franchises || [];
  const unsold = result.unsold_players || [];
  const bids = result.bid_history || [];
  const queue = result.queue_summary || {};

  const roomInfo = document.getElementById("resultsRoomInfo");

  if (roomInfo) {
    roomInfo.textContent =
      `ROOM ${room.room_code || "—"} · ${String(room.auction_type || "").toUpperCase()} AUCTION`;
  }

  // OVERVIEW

  const totalPlayers = franchises.reduce(
    (sum, team) => sum + Number(team.total_players || 0),
    0
  );

  const totalSpent = franchises.reduce(
    (sum, team) => sum + Number(team.spent_lakhs || 0),
    0
  );

  const overview = document.getElementById("resultsOverview");

  if (overview) {
    overview.innerHTML = `
      <div class="results-overview-card">
        <span>PLAYERS SOLD</span>
        <strong>${Number(queue.sold || totalPlayers)}</strong>
      </div>

      <div class="results-overview-card">
        <span>UNSOLD PLAYERS</span>
        <strong>${unsold.length}</strong>
      </div>

      <div class="results-overview-card">
        <span>FRANCHISES</span>
        <strong>${franchises.length}</strong>
      </div>

      <div class="results-overview-card">
        <span>TOTAL AUCTION SPEND</span>
        <strong>${formatLakhs(totalSpent)}</strong>
      </div>
    `;
  }

  // FRANCHISES

  const franchiseGrid = document.getElementById(
    "resultsFranchiseGrid"
  );

  const franchiseCount = document.getElementById(
    "resultsFranchiseCount"
  );

  if (franchiseCount) {
    franchiseCount.textContent =
      `${franchises.length} FRANCHISES`;
  }

  if (franchiseGrid) {
    franchiseGrid.innerHTML = franchises.length
      ? franchises.map((team, index) => {
          const players = team.players || [];

          return `
            <article class="results-franchise-card">

              <div class="results-franchise-header">
                <div>
                  <h4>${escapeHTML(team.franchise_code || "TEAM")}</h4>
                  <small>
                    Owner: ${escapeHTML(team.owner_name || "—")}
                    ${team.is_host ? " · HOST" : ""}
                  </small>
                </div>

                <span class="results-franchise-status">
                  ${team.is_active ? "ACTIVE" : "LEFT ROOM"}
                </span>
              </div>

              <div class="results-franchise-stats">

                <div>
                  <span>SQUAD</span>
                  <strong>${Number(team.total_players || 0)}/25</strong>
                </div>

                <div>
                  <span>OVERSEAS</span>
                  <strong>${Number(team.overseas_count || 0)}/8</strong>
                </div>

                <div>
                  <span>INDIAN</span>
                  <strong>${Number(team.indian_count || 0)}</strong>
                </div>

                <div>
                  <span>PURSE SPENT</span>
                  <strong>${formatLakhs(team.spent_lakhs || 0)}</strong>
                </div>

                <div>
                  <span>PURSE LEFT</span>
                  <strong>${formatLakhs(team.remaining_lakhs || 0)}</strong>
                </div>

                <div>
                  <span>PLAYERS</span>
                  <strong>${players.length}</strong>
                </div>

              </div>

              <div class="results-role-breakdown">
                <span>Batters: ${Number(team.batters || 0)}</span>
                <span>Bowlers: ${Number(team.bowlers || 0)}</span>
                <span>All-rounders: ${Number(team.all_rounders || 0)}</span>
                <span>Wicketkeepers: ${Number(team.wicketkeepers || 0)}</span>
              </div>

              <details class="results-squad-details">
                <summary>VIEW COMPLETE SQUAD (${players.length})</summary>

                <div class="results-player-list">
                  ${
                    players.length
                      ? players.map(player => `
                          <div class="results-player-row">
                            <div>
                              <strong>
                                ${escapeHTML(player.player_name || "Unknown")}
                              </strong>

                              <small>
                                ${escapeHTML(player.role || "Player")}
                                · ${escapeHTML(player.country || "Unknown")}
                                · ${player.is_overseas ? "OVERSEAS" : "INDIAN"}
                              </small>
                            </div>

                            <span class="results-player-price">
                              ${formatLakhs(player.purchase_price_lakhs || 0)}
                            </span>
                          </div>
                        `).join("")
                      : '<div class="results-empty">No players purchased.</div>'
                  }
                </div>
              </details>

            </article>
          `;
        }).join("")
      : '<div class="results-empty">No franchise results found.</div>';
  }

  // UNSOLD PLAYERS

  const unsoldList = document.getElementById("resultsUnsoldList");
  const unsoldCount = document.getElementById("resultsUnsoldCount");

  if (unsoldCount) {
    unsoldCount.textContent = `${unsold.length} PLAYERS`;
  }

  if (unsoldList) {
    unsoldList.innerHTML = unsold.length
      ? unsold.map(player => `
          <div class="results-unsold-player">
            <div>
              <strong>${escapeHTML(player.player_name || "Unknown")}</strong>
              <small>
                ${escapeHTML(player.role || "Player")}
                · ${escapeHTML(player.country || "Unknown")}
              </small>
            </div>

            <span>
              Base: ${formatLakhs(player.base_price_lakhs || 0)}
            </span>
          </div>
        `).join("")
      : '<div class="results-empty">All players in the auction queue were sold!</div>';
  }

  // BID HISTORY

  const bidHistory = document.getElementById("resultsBidHistory");
  const bidCount = document.getElementById("resultsBidCount");

  if (bidCount) {
    bidCount.textContent = `${bids.length} BIDS`;
  }

  if (bidHistory) {
    bidHistory.innerHTML = bids.length
      ? bids.map(bid => {
          const voided = Boolean(bid.is_voided);

          return `
            <tr>
              <td class="${voided ? "results-bid-voided" : ""}">
                ${escapeHTML(bid.player_name || "Unknown")}
              </td>

              <td>${escapeHTML(bid.franchise_code || "—")}</td>

              <td>${escapeHTML(bid.owner_name || "—")}</td>

              <td>${formatLakhs(bid.bid_amount_lakhs || 0)}</td>

              <td>
                <span class="results-bid-status ${voided ? "voided" : "valid"}">
                  ${voided ? "WITHDRAWN" : "VALID"}
                </span>
              </td>
            </tr>
          `;
        }).join("")
      : `
          <tr>
            <td colspan="5">No bids were recorded.</td>
          </tr>
        `;
  }
}

/* =========================================
   CRICHAMMER SQUAD COMPARISON ENGINE
========================================= */

let squadComparisonRunning = false;
let savedSquadComparison = null;

function chClamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function chNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function chAverage(values, fallback = 55) {
  const valid = values.filter(value => value !== null && Number.isFinite(value));

  if (!valid.length) return fallback;

  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function chRole(player) {
  const role = String(player.role || "").toLowerCase();

  if (role.includes("wicket")) return "wicketkeeper";
  if (role.includes("all")) return "allrounder";
  if (role.includes("bowl")) return "bowler";

  return "batter";
}

function chBattingScore(player) {
  const runs = chNumber(player.ipl_runs);
  const average = chNumber(player.batting_average);
  const strikeRate = chNumber(player.strike_rate);
  const matches = chNumber(player.ipl_matches);

  const scores = [];

  if (runs !== null) scores.push(chClamp(runs / 800 * 100));
  if (average !== null) scores.push(chClamp(average / 40 * 100));
  if (strikeRate !== null) scores.push(chClamp(strikeRate / 160 * 100));
  if (matches !== null) scores.push(chClamp(matches / 80 * 100));

  return scores.length ? chAverage(scores) : null;
}

function chBowlingScore(player) {
  const wickets = chNumber(player.ipl_wickets);
  const economy = chNumber(player.economy);
  const average = chNumber(player.bowling_average);
  const matches = chNumber(player.ipl_matches);

  const scores = [];

  if (wickets !== null) scores.push(chClamp(wickets / 60 * 100));

  if (economy !== null && economy > 0) {
    scores.push(chClamp((12 - economy) / 6 * 100));
  }

  if (average !== null && average > 0) {
    scores.push(chClamp((55 - average) / 40 * 100));
  }

  if (matches !== null) scores.push(chClamp(matches / 80 * 100));

  return scores.length ? chAverage(scores) : null;
}

function chTeamAnalysis(team) {
  const players = team.players || [];

  const batters = players.filter(p => chRole(p) === "batter");
  const bowlers = players.filter(p => chRole(p) === "bowler");
  const allRounders = players.filter(p => chRole(p) === "allrounder");
  const keepers = players.filter(p => chRole(p) === "wicketkeeper");

  const overseas = players.filter(p => Boolean(p.is_overseas)).length;
  const indian = players.length - overseas;

  const battingStats = [
    ...batters.map(chBattingScore),
    ...allRounders.map(chBattingScore),
    ...keepers.map(chBattingScore)
  ];

  const bowlingStats = [
    ...bowlers.map(chBowlingScore),
    ...allRounders.map(chBowlingScore)
  ];

  const actualBatting = battingStats.some(v => v !== null);
  const actualBowling = bowlingStats.some(v => v !== null);

  const battingScore = actualBatting
    ? chAverage(battingStats)
    : chClamp(45 + batters.length * 5 + allRounders.length * 3);

  const bowlingScore = actualBowling
    ? chAverage(bowlingStats)
    : chClamp(40 + bowlers.length * 6 + allRounders.length * 3);

  const allRounderScore = allRounders.length
    ? chAverage(allRounders.map(player => {
        const bat = chBattingScore(player);
        const bowl = chBowlingScore(player);

        if (bat === null && bowl === null) return 55;
        if (bat === null) return bowl;
        if (bowl === null) return bat;

        return (bat + bowl) / 2;
      })) * Math.min(1, allRounders.length / 2)
        + 45 * (1 - Math.min(1, allRounders.length / 2))
    : 25;

  const wicketkeeperScore = keepers.length
    ? chClamp(65 + Math.min(2, keepers.length - 1) * 12)
    : 20;

  const overseasScore = chClamp(
    overseas >= 4 && overseas <= 8
      ? 100 - Math.abs(overseas - 6) * 5
      : overseas < 4
        ? 65 + overseas * 7
        : 60
  );

  const indianScore = chClamp(
    indian >= 17 ? 100 :
    indian >= 14 ? 85 :
    indian >= 11 ? 70 :
    indian * 6
  );

  const squadSize = players.length;

  const sizeScore = squadSize >= 18 && squadSize <= 25
    ? 100
    : squadSize < 18
      ? chClamp(squadSize / 18 * 100)
      : 80;

  const roleBalanceScore = chClamp(
    100
    - Math.abs(batters.length - 7) * 7
    - Math.abs(bowlers.length - 7) * 7
    - Math.abs(allRounders.length - 4) * 5
    - Math.max(0, 1 - keepers.length) * 15
  );

  const squadBalanceScore =
    sizeScore * 0.45 +
    roleBalanceScore * 0.55;

  const categories = [
    { key: "batting", label: "Batting strength", score: battingScore, weight: 25 },
    { key: "bowling", label: "Bowling strength", score: bowlingScore, weight: 25 },
    { key: "allrounders", label: "All-rounder strength", score: allRounderScore, weight: 15 },
    { key: "wicketkeeping", label: "Wicketkeeping", score: wicketkeeperScore, weight: 10 },
    { key: "overseas", label: "Overseas balance", score: overseasScore, weight: 10 },
    { key: "indian", label: "Indian player depth", score: indianScore, weight: 10 },
    { key: "balance", label: "Overall squad balance", score: squadBalanceScore, weight: 5 }
  ];

  const totalScore = categories.reduce(
    (sum, category) => sum + category.score * category.weight / 100,
    0
  );

  const sortedCategories = [...categories].sort(
    (a, b) => b.score - a.score
  );

  const weakest = [...categories].sort(
    (a, b) => a.score - b.score
  )[0];

  const strongest = sortedCategories[0];

  return {
    team,
    players,
    categories,
    totalScore: Math.round(totalScore * 10) / 10,
    strongest,
    weakest,
    batters: batters.length,
    bowlers: bowlers.length,
    allRounders: allRounders.length,
    keepers: keepers.length,
    overseas,
    indian,
    squadSize,
    battingScore,
    bowlingScore,
    allRounderScore,
    wicketkeeperScore,
    overseasScore,
    indianScore,
    squadBalanceScore
  };
}

function chStrengthText(analysis) {
  const category = analysis.strongest;

  const messages = {
    batting: "Strongest department is batting. The available batting statistics and batting depth give this team an advantage.",
    bowling: "Bowling is the strongest department, supported by its available bowling statistics and bowling depth.",
    allrounders: "The all-rounder collection is a major strength, offering flexibility across batting and bowling.",
    wicketkeeping: "Wicketkeeping depth is a positive feature of this squad.",
    overseas: "The overseas combination is well balanced within the squad limit.",
    indian: "Strong Indian player depth gives this franchise more domestic options.",
    balance: "The overall squad structure is well distributed across player roles."
  };

  return messages[category.key];
}

function chWeaknessText(analysis) {
  const category = analysis.weakest;

  const messages = {
    batting: "Batting depth or available batting statistics are comparatively weaker. Consider adding reliable top-order and middle-order batters.",
    bowling: "Bowling depth or available bowling statistics are comparatively weaker. More wicket-taking and economical bowling options would help.",
    allrounders: "The all-rounder department needs attention. More players who contribute in both departments could improve flexibility.",
    wicketkeeping: "Wicketkeeping cover is limited. Consider securing a dependable first-choice keeper and backup.",
    overseas: "The overseas combination could be improved. Review the overseas options and role coverage.",
    indian: "Indian player depth is relatively limited. More quality domestic backups would improve squad flexibility.",
    balance: "The squad could be more balanced. Review role distribution and the number of players in each department."
  };

  return messages[category.key];
}

function chRenderRanking(analyses) {
  const ranking = document.getElementById("squadRankingList");

  if (!ranking) return;

  ranking.innerHTML = analyses.map((analysis, index) => {
    const team = analysis.team;
    const code = escapeHTML(team.franchise_code || "TEAM");
    const score = analysis.totalScore.toFixed(1);

    const rankLabel = index === 0 ? "CHAMPION SQUAD" :
      index === 1 ? "RUNNER-UP" :
      index === 2 ? "3RD PLACE" :
      `${index + 1}TH PLACE`;

    return `
      <article class="ch-ranking-card"
        style="animation-delay:${Math.min(index * 0.07, 0.5)}s">

        <div class="ch-ranking-top">
          <div class="ch-rank-number">${index + 1}</div>

          <div class="ch-rank-team">
            <strong>${code}</strong>
            <small>${rankLabel} · ${analysis.squadSize} PLAYERS</small>
          </div>

          <div class="ch-rank-score">
            ${score}<small>/100</small>
          </div>
        </div>

        <div class="ch-rank-bar">
          <span style="width:${analysis.totalScore}%"></span>
        </div>

        <div class="ch-rank-insights">
          <div class="ch-rank-insight strength">
            <small>✦ BIGGEST STRENGTH</small>
            <p>${escapeHTML(chStrengthText(analysis))}</p>
          </div>

          <div class="ch-rank-insight weakness">
            <small>▲ BIGGEST WEAKNESS</small>
            <p>${escapeHTML(chWeaknessText(analysis))}</p>
          </div>
        </div>

        <div class="ch-rank-insights" style="margin-top:10px">
          <div class="ch-rank-insight">
            <small>PLAYER COMPOSITION</small>
            <p>
              ${analysis.batters} Batters · ${analysis.bowlers} Bowlers ·
              ${analysis.allRounders} All-rounders · ${analysis.keepers} Keepers
            </p>
          </div>

          <div class="ch-rank-insight">
            <small>PLAYER NATIONALITY</small>
            <p>${analysis.indian} Indian · ${analysis.overseas} Overseas</p>
          </div>
        </div>

      </article>
    `;
  }).join("");
}

function chRenderAwards(analyses) {
  const awards = document.getElementById("squadAwardsGrid");

  if (!awards) return;

  const bestOf = key => [...analyses].sort(
    (a, b) => b[key] - a[key]
  )[0];

  const awardList = [
    ["BEST BATTING UNIT", bestOf("battingScore")],
    ["BEST BOWLING UNIT", bestOf("bowlingScore")],
    ["BEST ALL-ROUNDERS", bestOf("allRounderScore")],
    ["BEST WICKETKEEPING", bestOf("wicketkeeperScore")],
    ["BEST OVERSEAS BALANCE", bestOf("overseasScore")],
    ["MOST BALANCED SQUAD", bestOf("squadBalanceScore")]
  ];

  awards.innerHTML = awardList.map(([title, winner]) => `
    <div class="ch-award-card">
      <span>🏅 ${title}</span>
      <strong>${escapeHTML(winner.team.franchise_code || "TEAM")}</strong>
    </div>
  `).join("");
}

function chLaunchConfetti() {
  const container = document.getElementById("squadWinnerConfetti");

  if (!container) return;

  container.innerHTML = "";

  const colours = ["#f4c95d", "#55d6d0", "#ff947d", "#ffffff", "#73a9ff"];

  for (let i = 0; i < 38; i++) {
    const piece = document.createElement("span");

    piece.className = "ch-confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colours[i % colours.length];
    piece.style.animationDelay = `${Math.random() * 0.55}s`;
    piece.style.transform = `rotate(${Math.random() * 180}deg)`;

    container.appendChild(piece);
  }

  setTimeout(() => {
    container.innerHTML = "";
  }, 2600);
}

function chShowComparison(analyses) {
  const winner = analyses[0];

  document.getElementById("squadWinnerName").textContent =
    winner.team.franchise_code || "WINNER";

  document.getElementById("squadWinnerScore").textContent =
    `${winner.totalScore.toFixed(1)}/100`;

  chRenderRanking(analyses);
  chRenderAwards(analyses);

  document.getElementById("squadComparisonLoading").hidden = true;
  document.getElementById("squadComparisonResults").hidden = false;

  chLaunchConfetti();

  document.getElementById("squadComparisonResults").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

async function runSquadComparison() {
  if (squadComparisonRunning) return;

  if (!auctionResultsData?.franchises?.length) {
    showToast("Load final auction results before comparing squads.");
    return;
  }

  const franchises = auctionResultsData.franchises.filter(team =>
    (team.players || []).length > 0
  );

  if (franchises.length < 2) {
    showToast("At least two completed franchise squads are required.");
    return;
  }

  squadComparisonRunning = true;

  const button = document.getElementById("compareSquadsBtn");
  const loading = document.getElementById("squadComparisonLoading");
  const results = document.getElementById("squadComparisonResults");

  button.disabled = true;
  button.innerHTML = "ANALYSING SQUADS...";

  results.hidden = true;
  loading.hidden = false;

  const loadingText = document.getElementById("squadComparisonLoadingText");

  const messages = [
    "Analysing player statistics...",
    "Checking batting and bowling strength...",
    "Evaluating overseas and Indian balance...",
    "Calculating franchise scores...",
    "Preparing the final rankings..."
  ];

  let messageIndex = 0;

  const messageTimer = setInterval(() => {
    messageIndex = (messageIndex + 1) % messages.length;
    loadingText.textContent = messages[messageIndex];
  }, 350);

  try {
    if (!savedSquadComparison) {
  savedSquadComparison = franchises
    .map(chTeamAnalysis)
    .sort((a, b) => b.totalScore - a.totalScore);
}

await new Promise(resolve => setTimeout(resolve, 1800));

chShowComparison(savedSquadComparison);

  } catch (error) {
    console.error("SQUAD COMPARISON ERROR:", error);
    showToast("Unable to compare squads. Please refresh final results.");

    loading.hidden = true;

  } finally {
    clearInterval(messageTimer);

    squadComparisonRunning = false;

    button.disabled = false;
    button.innerHTML = `
      <span class="ch-compare-button-icon">✦</span>
      <span>COMPARE & REVEAL THE BEST SQUAD</span>
      <span class="ch-compare-arrow">→</span>
    `;
  }
}

document.getElementById("compareSquadsBtn")
  ?.addEventListener("click", runSquadComparison);

document.getElementById("compareSquadsAgainBtn")
  ?.addEventListener("click", runSquadComparison);

/* =========================================
   RESULTS BUTTONS
========================================= */

document.getElementById("viewFinalResultsBtn")
  ?.addEventListener("click", async () => {

    const panel = document.getElementById("auctionResultsPanel");

    if (!panel) {
      showToast("Final results panel not found.");
      return;
    }

    panel.hidden = false;

    panel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    await loadAuctionResults();
  });


document.getElementById("refreshAuctionResultsBtn")
  ?.addEventListener("click", () => {
    loadAuctionResults();
  });