(function () {
  'use strict';

  var STORAGE_KEY = 'nineMensMorrisProfiles';
  var GUEST_ID = 'guest';

  var profiles = [];
  /** @type {{ id0: string, id1: string } | null} */
  var currentMatch = null;

  var screenHome = document.getElementById('screen-home');
  var screenProfiles = document.getElementById('screen-profiles');
  var screenPlay = document.getElementById('screen-play');
  var screenGame = document.getElementById('screen-game');

  var btnMakeProfile = document.getElementById('btn-make-profile');
  var btnPlayGame = document.getElementById('btn-play-game');
  var btnProfilesBack = document.getElementById('btn-profiles-back');
  var formAddProfile = document.getElementById('form-add-profile');
  var profileNameInput = document.getElementById('profile-name-input');
  var profileFormError = document.getElementById('profile-form-error');
  var profileList = document.getElementById('profile-list');

  var playPanelPick = document.getElementById('play-panel-pick');
  var playPanelNeed = document.getElementById('play-panel-need');
  var pickPlayer0 = document.getElementById('pick-player-0');
  var pickPlayer1 = document.getElementById('pick-player-1');
  var pickError = document.getElementById('pick-error');
  var btnStartMatch = document.getElementById('btn-start-match');
  var btnPlayBack = document.getElementById('btn-play-back');
  var btnNeedGoProfiles = document.getElementById('btn-need-go-profiles');
  var btnNeedBack = document.getElementById('btn-need-back');
  var btnQuitGame = document.getElementById('btn-quit-game');

  var gameApi = window.NineMensMorris;

  if (!screenHome || !gameApi) {
    return;
  }

  function normalizeProfile(p) {
    if (typeof p.played !== 'number' || p.played < 0) {
      p.played = 0;
    }
    if (typeof p.wins !== 'number' || p.wins < 0) {
      p.wins = 0;
    }
    return p;
  }

  function loadProfiles() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      profiles = Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      profiles = [];
    }
    var i;
    for (i = 0; i < profiles.length; i++) {
      normalizeProfile(profiles[i]);
    }
    ensureGuestProfile();
  }

  function ensureGuestProfile() {
    profiles = profiles.filter(function (p) {
      return p.id !== GUEST_ID;
    });
    profiles.unshift({
      id: GUEST_ID,
      name: 'Guest'
    });
  }

  function saveProfiles() {
    try {
      var toSave = profiles.filter(function (p) {
        return p.id !== GUEST_ID;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {
      /* ignore quota */
    }
  }

  function findProfile(id) {
    var i;
    for (i = 0; i < profiles.length; i++) {
      if (profiles[i].id === id) {
        return profiles[i];
      }
    }
    return null;
  }

  /** Label shown next to profile names (Guest has no win rate). */
  function formatProfileDisplay(p) {
    if (!p) {
      return '';
    }
    if (p.id === GUEST_ID) {
      return p.name;
    }
    var w = p.wins | 0;
    var pl = p.played | 0;
    return p.name + ' — ' + w + '/' + pl + ' wins';
  }

  function newProfileId() {
    return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function showScreen(id) {
    [screenHome, screenProfiles, screenPlay, screenGame].forEach(function (el) {
      if (!el) {
        return;
      }
      el.classList.toggle('screen--active', el.id === id);
    });
  }

  function renderProfileList() {
    profileList.innerHTML = '';
    profiles.forEach(function (p) {
      var li = document.createElement('li');
      var span = document.createElement('span');
      span.textContent = formatProfileDisplay(p);
      li.appendChild(span);
      if (p.id !== GUEST_ID) {
        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'btn-remove';
        rm.setAttribute('aria-label', 'Remove ' + p.name);
        rm.textContent = 'Remove';
        rm.addEventListener('click', function () {
          profiles = profiles.filter(function (x) {
            return x.id !== p.id;
          });
          saveProfiles();
          ensureGuestProfile();
          renderProfileList();
          refreshPlaySelects();
        });
        li.appendChild(rm);
      }
      profileList.appendChild(li);
    });
  }

  function refreshPlaySelects() {
    function fill(select) {
      var prev = select.value;
      select.innerHTML = '';
      var opt0 = document.createElement('option');
      opt0.value = '';
      opt0.textContent = 'Choose…';
      select.appendChild(opt0);
      profiles.forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = formatProfileDisplay(p);
        select.appendChild(opt);
      });
      if (prev && select.querySelector('option[value="' + prev + '"]')) {
        select.value = prev;
      }
    }
    fill(pickPlayer0);
    fill(pickPlayer1);
  }

  function applyMatchDisplayNames() {
    if (!currentMatch) {
      return;
    }
    loadProfiles();
    var a = findProfile(currentMatch.id0);
    var b = findProfile(currentMatch.id1);
    gameApi.setDisplayNames(formatProfileDisplay(a), formatProfileDisplay(b));
  }

  function openPlayScreen() {
    loadProfiles();
    pickError.textContent = '';
    if (profiles.length < 2) {
      playPanelPick.hidden = true;
      playPanelNeed.hidden = false;
    } else {
      playPanelNeed.hidden = true;
      playPanelPick.hidden = false;
      refreshPlaySelects();
    }
    showScreen('screen-play');
  }

  function startMatch() {
    pickError.textContent = '';
    var id0 = pickPlayer0.value;
    var id1 = pickPlayer1.value;
    if (!id0 || !id1) {
      pickError.textContent = 'Choose a profile for both players.';
      return;
    }
    if (id0 === id1) {
      pickError.textContent = 'Choose two different profiles.';
      return;
    }
    var p0 = findProfile(id0);
    var p1 = findProfile(id1);
    if (!p0 || !p1) {
      pickError.textContent = 'Profiles are out of date. Go back and try again.';
      refreshPlaySelects();
      return;
    }
    currentMatch = { id0: p0.id, id1: p1.id };
    gameApi.setDisplayNames(formatProfileDisplay(p0), formatProfileDisplay(p1));
    gameApi.resetMatch();
    showScreen('screen-game');
  }

  function recordMatchEnd(winnerIndex) {
    if (!currentMatch) {
      return;
    }
    loadProfiles();
    function bump(id, won) {
      if (id === GUEST_ID) {
        return;
      }
      var p = findProfile(id);
      if (!p) {
        return;
      }
      normalizeProfile(p);
      p.played = (p.played | 0) + 1;
      if (won) {
        p.wins = (p.wins | 0) + 1;
      }
    }
    bump(currentMatch.id0, winnerIndex === 0);
    bump(currentMatch.id1, winnerIndex === 1);
    saveProfiles();
    ensureGuestProfile();
    if (screenGame && screenGame.classList.contains('screen--active')) {
      applyMatchDisplayNames();
    }
  }

  gameApi.recordMatchEnd = function (winnerIndex) {
    recordMatchEnd(winnerIndex);
  };

  btnMakeProfile.addEventListener('click', function () {
    loadProfiles();
    profileFormError.textContent = '';
    profileNameInput.value = '';
    renderProfileList();
    showScreen('screen-profiles');
    profileNameInput.focus();
  });

  btnPlayGame.addEventListener('click', function () {
    loadProfiles();
    openPlayScreen();
  });

  btnProfilesBack.addEventListener('click', function () {
    showScreen('screen-home');
  });

  formAddProfile.addEventListener('submit', function (ev) {
    ev.preventDefault();
    profileFormError.textContent = '';
    var name = (profileNameInput.value || '').trim();
    if (!name) {
      profileFormError.textContent = 'Enter a name.';
      return;
    }
    if (name.length > 24) {
      profileFormError.textContent = 'Name is too long (24 characters max).';
      return;
    }
    if (name.toLowerCase() === 'guest') {
      profileFormError.textContent = 'That name is reserved. Use another name.';
      return;
    }
    var taken = profiles.some(function (p) {
      return p.name.toLowerCase() === name.toLowerCase();
    });
    if (taken) {
      profileFormError.textContent = 'That name is already used. Pick another.';
      return;
    }
    profiles.push(
      normalizeProfile({
        id: newProfileId(),
        name: name,
        played: 0,
        wins: 0
      })
    );
    saveProfiles();
    ensureGuestProfile();
    profileNameInput.value = '';
    renderProfileList();
    refreshPlaySelects();
    profileNameInput.focus();
  });

  btnPlayBack.addEventListener('click', function () {
    showScreen('screen-home');
  });

  btnNeedBack.addEventListener('click', function () {
    showScreen('screen-home');
  });

  btnNeedGoProfiles.addEventListener('click', function () {
    loadProfiles();
    profileFormError.textContent = '';
    profileNameInput.value = '';
    renderProfileList();
    showScreen('screen-profiles');
    profileNameInput.focus();
  });

  btnStartMatch.addEventListener('click', startMatch);

  btnQuitGame.addEventListener('click', function () {
    showScreen('screen-home');
  });

  loadProfiles();
  showScreen('screen-home');
})();
