'use strict';

// ─── Config ───────────────────────────────────────────────────────────────────

const CATEGORIES = {
  'wave-gaming':    'Wave/Wave Pro – Gaming',
  'wave-musician':  'Wave/Wave Pro – Musician',
  'pulse-musician': 'Pulse – Musician',
};

const PLATFORM_LABELS = {
  instagram: 'Instagram',
  tiktok:    'TikTok',
  youtube:   'YouTube',
  facebook:  'Facebook',
};

const PLATFORM_ABBR = {
  instagram: 'IG',
  tiktok:    'TK',
  youtube:   'YT',
  facebook:  'FB',
};

const SCORE_CRITERIA = [
  { key: 'nicheFit',          label: 'Niche Fit' },
  { key: 'cameraPresence',    label: 'Camera Presence' },
  { key: 'contentQuality',    label: 'Content Quality' },
  { key: 'ugcSuitability',    label: 'Raw UGC Suitability' },
  { key: 'conversionAngle',   label: 'Likely Conversion Angle' },
  { key: 'budgetFit',         label: 'Budget Fit ($200 UGC)' },
  { key: 'deliveryReliability', label: 'Delivery Reliability' },
];

const MAX_SCORE  = SCORE_CRITERIA.length * 5; // 35
const TIER_A_MIN = 28; // avg ≥ 4.0
const TIER_B_MIN = 21; // avg ≥ 3.0

const STATUS_LABELS = {
  researched:  'Researched',
  shortlisted: 'Shortlisted',
  outreached:  'Outreached',
  accepted:    'Accepted',
  declined:    'Declined',
};

const WEEKLY_RESEARCH_TARGET = 10; // per category (30 total)
const WEEKLY_OUTREACH_TARGET = 15; // 5 per category

// ─── State ────────────────────────────────────────────────────────────────────

let state = { creators: [] };

function loadState() {
  try {
    const raw = localStorage.getItem('ugc-tool-v1');
    if (raw) state = JSON.parse(raw);
  } catch (_) { /* ignore parse errors */ }
}

function saveState() {
  localStorage.setItem('ugc-tool-v1', JSON.stringify(state));
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtFollowers(n) {
  if (!n) return '—';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

function calcTier(total) {
  if (total >= TIER_A_MIN) return 'A';
  if (total >= TIER_B_MIN) return 'B';
  return 'C';
}

function calcTotalScore(scores) {
  return SCORE_CRITERIA.reduce((s, c) => s + (scores[c.key] || 0), 0);
}

function getWeekBounds() {
  const now  = new Date();
  const day  = now.getDay(); // 0=Sun
  const mon  = new Date(now);
  mon.setDate(now.getDate() - ((day + 6) % 7));
  mon.setHours(0, 0, 0, 0);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  sun.setHours(23, 59, 59, 999);
  return { start: mon.getTime(), end: sun.getTime() };
}

function getWeekLabel() {
  const { start, end } = getWeekBounds();
  const fmt = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const year = new Date(end).getFullYear();
  return `${fmt(start)} – ${fmt(end)}, ${year}`;
}

function isThisWeek(ts) {
  const { start, end } = getWeekBounds();
  return ts >= start && ts <= end;
}

// ─── Scoring UI ───────────────────────────────────────────────────────────────

function buildScoringGrid() {
  const grid = document.getElementById('scoringGrid');
  grid.innerHTML = SCORE_CRITERIA.map(c => `
    <div class="score-row">
      <span class="score-crit-label">${c.label}</span>
      <div class="score-radio-group">
        ${[1, 2, 3, 4, 5].map(v => `
          <label class="score-radio-label" title="${scoreTip(c.key, v)}">
            <input type="radio" name="sc_${c.key}" value="${v}" />
            <span class="score-radio-pip">${v}</span>
          </label>
        `).join('')}
      </div>
      <span class="score-picked" id="spv_${c.key}">—</span>
    </div>
  `).join('');

  grid.querySelectorAll('input[type="radio"]').forEach(r =>
    r.addEventListener('change', refreshScoreSummary)
  );
}

function scoreTip(key, v) {
  const tips = {
    nicheFit:            ['Unrelated niche', 'Weak fit', 'Moderate fit', 'Good fit', 'Perfect niche match'],
    cameraPresence:      ['Uncomfortable on cam', 'Stiff / awkward', 'Decent', 'Confident', 'Natural & magnetic'],
    contentQuality:      ['Poor quality', 'Below average', 'Average', 'Polished', 'High production value'],
    ugcSuitability:      ['Not ad-ready', 'Needs work', 'Usable', 'Good raw UGC', 'Ready-to-license content'],
    conversionAngle:     ['No clear hook', 'Weak angle', 'Some potential', 'Clear angle', 'Strong conversion hook'],
    budgetFit:           ['Expects $1k+', 'Likely $500+', 'Maybe $300', 'Probably $200', 'Ideal $200 fit'],
    deliveryReliability: ['Very unreliable', 'Questionable', 'Uncertain', 'Probably reliable', 'Very dependable'],
  };
  return `${v} – ${(tips[key] || [])[v - 1] || ''}`;
}

function refreshScoreSummary() {
  let total = 0;
  let allSet = true;

  SCORE_CRITERIA.forEach(c => {
    const sel = document.querySelector(`input[name="sc_${c.key}"]:checked`);
    const valEl = document.getElementById(`spv_${c.key}`);
    if (sel) {
      const v = parseInt(sel.value, 10);
      total += v;
      valEl.textContent = v;
      valEl.className = `score-picked score-v${v}`;
    } else {
      valEl.textContent = '—';
      valEl.className = 'score-picked';
      allSet = false;
    }
  });

  const totalEl = document.getElementById('totalScoreDisplay');
  const tierEl  = document.getElementById('tierDisplay');

  if (allSet) {
    const tier = calcTier(total);
    totalEl.textContent = `${total} / ${MAX_SCORE}`;
    tierEl.textContent  = `${tier}-Tier`;
    tierEl.className    = `tier-badge tier-${tier.toLowerCase()}`;
  } else {
    totalEl.textContent = '—';
    tierEl.textContent  = '—';
    tierEl.className    = 'tier-badge';
  }
}

function readScores() {
  const scores = {};
  SCORE_CRITERIA.forEach(c => {
    const sel = document.querySelector(`input[name="sc_${c.key}"]:checked`);
    scores[c.key] = sel ? parseInt(sel.value, 10) : 0;
  });
  return scores;
}

function applyScores(scores) {
  SCORE_CRITERIA.forEach(c => {
    const v = scores[c.key] || 0;
    if (v > 0) {
      const radio = document.querySelector(`input[name="sc_${c.key}"][value="${v}"]`);
      if (radio) radio.checked = true;
    }
  });
  refreshScoreSummary();
}

function clearScores() {
  document.querySelectorAll('#scoringGrid input[type="radio"]').forEach(r => r.checked = false);
  refreshScoreSummary();
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

function upsertCreator(data) {
  const now = Date.now();
  if (data.id) {
    state.creators = state.creators.map(c =>
      c.id === data.id ? { ...c, ...data, updatedAt: now } : c
    );
  } else {
    state.creators.push({
      ...data,
      id:        uid(),
      status:    'researched',
      createdAt: now,
      updatedAt: now,
    });
  }
  saveState();
}

function deleteCreator(id) {
  state.creators = state.creators.filter(c => c.id !== id);
  saveState();
}

function setStatus(id, status) {
  state.creators = state.creators.map(c =>
    c.id === id ? { ...c, status, updatedAt: Date.now() } : c
  );
  saveState();
}

// ─── Form ─────────────────────────────────────────────────────────────────────

function resetForm() {
  document.getElementById('creatorForm').reset();
  document.getElementById('editId').value = '';
  document.getElementById('formTitle').textContent = 'Add New Creator';
  document.getElementById('formSubmitBtn').textContent = 'Save Creator';
  clearScores();
}

function populateForm(creator) {
  document.getElementById('editId').value      = creator.id;
  document.getElementById('fName').value       = creator.name        || '';
  document.getElementById('fUrl').value        = creator.url         || '';
  document.getElementById('fCategory').value   = creator.category    || '';
  document.getElementById('fFollowers').value  = creator.followers   || '';
  document.getElementById('fLocation').value   = creator.location    || '';
  document.getElementById('fGender').value     = creator.gender      || '';
  document.getElementById('fRecent').value     = creator.recentPosts || 'yes';
  document.getElementById('fCompeting').value  = creator.competing   || 'no';
  document.getElementById('fNotes').value      = creator.notes       || '';

  document.querySelectorAll('input[name="platform"]').forEach(cb => {
    cb.checked = (creator.platforms || []).includes(cb.value);
  });

  applyScores(creator.scores || {});
  document.getElementById('formTitle').textContent     = 'Edit Creator';
  document.getElementById('formSubmitBtn').textContent = 'Update Creator';
}

document.getElementById('creatorForm').addEventListener('submit', function (e) {
  e.preventDefault();

  const name = document.getElementById('fName').value.trim();
  const cat  = document.getElementById('fCategory').value;
  if (!name || !cat) {
    alert('Please fill in Name and Category.');
    return;
  }

  const scores   = readScores();
  const total    = calcTotalScore(scores);
  const platforms = [...document.querySelectorAll('input[name="platform"]:checked')].map(cb => cb.value);

  const data = {
    id:          document.getElementById('editId').value || null,
    name,
    url:         document.getElementById('fUrl').value.trim(),
    platforms,
    category:    cat,
    followers:   parseInt(document.getElementById('fFollowers').value, 10) || 0,
    location:    document.getElementById('fLocation').value.trim(),
    gender:      document.getElementById('fGender').value,
    recentPosts: document.getElementById('fRecent').value,
    competing:   document.getElementById('fCompeting').value,
    notes:       document.getElementById('fNotes').value.trim(),
    scores,
    totalScore:  total,
    tier:        calcTier(total),
  };

  upsertCreator(data);
  resetForm();
  switchTab('creators');
});

document.getElementById('cancelEdit').addEventListener('click', function () {
  resetForm();
  switchTab('creators');
});

// ─── Tabs ─────────────────────────────────────────────────────────────────────

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === name)
  );
  document.querySelectorAll('.tab-content').forEach(s =>
    s.classList.toggle('active', s.id === `tab-${name}`)
  );
  if (name === 'dashboard') renderDashboard();
  if (name === 'creators')  renderCreatorList();
  if (name === 'shortlist') renderShortlist();
  if (name === 'outreach')  renderOutreach();
}

document.querySelectorAll('.tab').forEach(tab =>
  tab.addEventListener('click', () => switchTab(tab.dataset.tab))
);

// ─── Dashboard ────────────────────────────────────────────────────────────────

function renderDashboard() {
  const week     = getWeekBounds();
  const thisWeek = state.creators.filter(c => c.createdAt >= week.start && c.createdAt <= week.end);
  const outreachedThisWeek = state.creators.filter(c =>
    ['outreached', 'accepted'].includes(c.status) &&
    (c.updatedAt || c.createdAt) >= week.start
  );
  const shortlisted = state.creators.filter(c =>
    ['shortlisted', 'outreached', 'accepted'].includes(c.status)
  );

  const stats = [
    { label: 'Researched This Week', value: thisWeek.length,            target: 30,                       color: 'blue' },
    { label: 'Total in Database',    value: state.creators.length,      target: null,                     color: 'purple' },
    { label: 'Shortlisted',          value: shortlisted.length,         target: WEEKLY_OUTREACH_TARGET,   color: 'green' },
    { label: 'Outreached This Week', value: outreachedThisWeek.length,  target: WEEKLY_OUTREACH_TARGET,   color: 'teal' },
  ];

  document.getElementById('dashStats').innerHTML = stats.map(s => `
    <div class="stat-card card color-${s.color}">
      <div class="stat-value">
        ${s.value}${s.target ? `<span class="stat-denom"> / ${s.target}</span>` : ''}
      </div>
      <div class="stat-label">${s.label}</div>
      ${s.target ? `
        <div class="stat-bar-track">
          <div class="stat-bar" style="width:${Math.min(100, (s.value / s.target) * 100)}%"></div>
        </div>
      ` : ''}
    </div>
  `).join('');

  // Per-category weekly progress
  document.getElementById('weeklyProgress').innerHTML = Object.entries(CATEGORIES).map(([key, label]) => {
    const catThisWeek = thisWeek.filter(c => c.category === key).length;
    const pct = Math.min(100, (catThisWeek / WEEKLY_RESEARCH_TARGET) * 100);
    return `
      <div class="prog-item">
        <div class="prog-item-hd">
          <span>${label}</span>
          <span class="prog-count">${catThisWeek} / ${WEEKLY_RESEARCH_TARGET}</span>
        </div>
        <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');

  // Category breakdown totals
  document.getElementById('categoryBreakdown').innerHTML = Object.entries(CATEGORIES).map(([key, label]) => {
    const all   = state.creators.filter(c => c.category === key);
    const sl    = all.filter(c => ['shortlisted', 'outreached', 'accepted'].includes(c.status));
    const aCount = all.filter(c => c.tier === 'A').length;
    const bCount = all.filter(c => c.tier === 'B').length;
    return `
      <div class="cat-row">
        <span class="cat-row-label">${label}</span>
        <div class="cat-pills">
          <span class="pill pill-grey">${all.length} total</span>
          <span class="pill pill-a">A: ${aCount}</span>
          <span class="pill pill-b">B: ${bCount}</span>
          <span class="pill pill-green">${sl.length} shortlisted</span>
        </div>
      </div>
    `;
  }).join('');

  // A-tier highlight
  const aTier = state.creators
    .filter(c => c.tier === 'A')
    .sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0))
    .slice(0, 6);

  document.getElementById('dashATier').innerHTML = aTier.length
    ? `<div class="mini-grid">${aTier.map(miniCard).join('')}</div>`
    : '<p class="empty">No A-tier creators yet. Add and score creators to see them here.</p>';
}

function miniCard(c) {
  return `
    <div class="mini-card">
      <div class="mini-card-top">
        <span class="mini-name">${escHtml(c.name)}</span>
        <span class="tier-badge tier-${c.tier.toLowerCase()}">${c.tier}-Tier</span>
      </div>
      <div class="mini-meta">${CATEGORIES[c.category] || c.category}</div>
      ${c.followers ? `<div class="mini-meta">${fmtFollowers(c.followers)} followers</div>` : ''}
      <div class="mini-score">${c.totalScore} / ${MAX_SCORE}</div>
    </div>
  `;
}

// ─── Creator List ─────────────────────────────────────────────────────────────

function filteredCreators() {
  const q        = (document.getElementById('searchInput')?.value || '').toLowerCase();
  const cat      = document.getElementById('filterCategory')?.value || '';
  const tier     = document.getElementById('filterTier')?.value || '';
  const status   = document.getElementById('filterStatus')?.value || '';
  const platform = document.getElementById('filterPlatform')?.value || '';

  return state.creators
    .filter(c => {
      if (q && ![c.name, c.url, c.notes, c.location].some(f => f?.toLowerCase().includes(q))) return false;
      if (cat      && c.category !== cat)                             return false;
      if (tier     && c.tier !== tier)                               return false;
      if (status   && c.status !== status)                           return false;
      if (platform && !(c.platforms || []).includes(platform))       return false;
      return true;
    })
    .sort((a, b) => {
      const tierOrder = { A: 0, B: 1, C: 2 };
      const td = (tierOrder[a.tier] ?? 3) - (tierOrder[b.tier] ?? 3);
      return td !== 0 ? td : (b.totalScore || 0) - (a.totalScore || 0);
    });
}

function renderCreatorList() {
  const creators = filteredCreators();
  const countEl  = document.getElementById('creatorCount');
  countEl.textContent = `${creators.length} creator${creators.length !== 1 ? 's' : ''}`;

  const container = document.getElementById('creatorList');
  if (!creators.length) {
    container.innerHTML = '<div class="card empty">No creators match your filters. Try clearing some filters or add new creators.</div>';
    return;
  }

  container.innerHTML = `<div class="creator-grid">${creators.map(creatorCard).join('')}</div>`;

  container.querySelectorAll('[data-edit]').forEach(btn =>
    btn.addEventListener('click', () => startEdit(btn.dataset.edit))
  );
  container.querySelectorAll('[data-delete]').forEach(btn =>
    btn.addEventListener('click', () => {
      if (confirm(`Delete "${btn.dataset.name}"?`)) {
        deleteCreator(btn.dataset.delete);
        renderCreatorList();
        renderDashboard();
      }
    })
  );
  container.querySelectorAll('[data-setstatus]').forEach(sel =>
    sel.addEventListener('change', () => {
      setStatus(sel.dataset.setstatus, sel.value);
      renderCreatorList();
    })
  );
}

function creatorCard(c) {
  const platformBadges = (c.platforms || [])
    .map(p => `<span class="plat-badge plat-${p}">${PLATFORM_ABBR[p] || p}</span>`)
    .join('');

  const scoreRows = SCORE_CRITERIA.map(cr => {
    const v = c.scores?.[cr.key] || 0;
    const dots = [1,2,3,4,5].map(i =>
      `<span class="dot ${i <= v ? `dot-fill dot-v${v}` : ''}"></span>`
    ).join('');
    return `
      <div class="score-detail-row">
        <span class="score-detail-lbl">${cr.label}</span>
        <div class="score-dots">${dots}</div>
        <span class="score-detail-val score-v${v}">${v || '—'}</span>
      </div>
    `;
  }).join('');

  const flags = [];
  if ((c.followers || 0) > 100_000) flags.push('<span class="flag flag-red">100k+ followers</span>');
  if (c.recentPosts === 'no')       flags.push('<span class="flag flag-warn">Inactive</span>');
  if (c.competing === 'yes')        flags.push('<span class="flag flag-warn">Many brand deals</span>');
  if (c.recentPosts === 'yes')      flags.push('<span class="flag flag-ok">Active</span>');

  const urlHtml = c.url
    ? `<a href="${escHtml(c.url)}" target="_blank" rel="noopener" class="creator-url">${escHtml(c.url)}</a>`
    : '';

  return `
    <div class="creator-card card tier-left-${c.tier?.toLowerCase()}">
      <div class="creator-card-top">
        <div class="creator-info">
          <div class="creator-name-row">
            <span class="creator-name">${escHtml(c.name)}</span>
            ${platformBadges}
          </div>
          <div class="creator-meta-row">
            <span class="cat-pill">${CATEGORIES[c.category] || c.category}</span>
            ${c.followers ? `<span>${fmtFollowers(c.followers)} followers</span>` : ''}
            ${c.location   ? `<span>${escHtml(c.location)}</span>` : ''}
            ${c.gender     ? `<span>${escHtml(c.gender)}</span>` : ''}
          </div>
          ${urlHtml}
        </div>
        <div class="creator-score-col">
          <span class="tier-badge tier-${c.tier?.toLowerCase()}">${c.tier || '?'}-Tier</span>
          <span class="score-big">${c.totalScore || 0}<span class="score-max"> / ${MAX_SCORE}</span></span>
        </div>
      </div>

      <div class="score-details">${scoreRows}</div>

      ${flags.length ? `<div class="flags-row">${flags.join('')}</div>` : ''}
      ${c.notes ? `<p class="creator-notes">${escHtml(c.notes)}</p>` : ''}

      <div class="creator-card-footer">
        <select class="status-select" data-setstatus="${c.id}">
          ${Object.entries(STATUS_LABELS).map(([v, l]) =>
            `<option value="${v}" ${c.status === v ? 'selected' : ''}>${l}</option>`
          ).join('')}
        </select>
        <div class="card-btns">
          <button class="btn-sm btn-ghost" data-edit="${c.id}">Edit</button>
          <button class="btn-sm btn-danger" data-delete="${c.id}" data-name="${escHtml(c.name)}">Delete</button>
        </div>
      </div>
    </div>
  `;
}

function startEdit(id) {
  const creator = state.creators.find(c => c.id === id);
  if (!creator) return;
  populateForm(creator);
  switchTab('add');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Filters ─────────────────────────────────────────────────────────────────

['searchInput', 'filterCategory', 'filterTier', 'filterStatus', 'filterPlatform'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input',  renderCreatorList);
    el.addEventListener('change', renderCreatorList);
  }
});

// ─── Shortlist ────────────────────────────────────────────────────────────────

function renderShortlist() {
  const html = Object.entries(CATEGORIES).map(([key, label]) => {
    const top5 = state.creators
      .filter(c => c.category === key)
      .sort((a, b) => {
        const to = { A: 0, B: 1, C: 2 };
        const td = (to[a.tier] ?? 3) - (to[b.tier] ?? 3);
        return td !== 0 ? td : (b.totalScore || 0) - (a.totalScore || 0);
      })
      .slice(0, 5);

    const aCnt = top5.filter(c => c.tier === 'A').length;
    const bCnt = top5.filter(c => c.tier === 'B').length;

    return `
      <div class="card shortlist-cat">
        <div class="shortlist-cat-hd">
          <h2>${label}</h2>
          <div class="shortlist-pills">
            <span class="pill pill-a">A: ${aCnt}</span>
            <span class="pill pill-b">B: ${bCnt}</span>
          </div>
        </div>
        ${top5.length
          ? `<div class="shortlist-rows">${top5.map((c, i) => shortlistRow(c, i + 1)).join('')}</div>`
          : '<p class="empty">No creators in this category yet.</p>'
        }
      </div>
    `;
  }).join('');

  document.getElementById('shortlistContent').innerHTML = html;

  // Status change in shortlist
  document.querySelectorAll('#shortlistContent [data-setstatus]').forEach(sel =>
    sel.addEventListener('change', () => {
      setStatus(sel.dataset.setstatus, sel.value);
      renderShortlist();
    })
  );
}

function shortlistRow(c, rank) {
  const platformBadges = (c.platforms || [])
    .map(p => `<span class="plat-badge plat-${p}">${PLATFORM_ABBR[p] || p}</span>`)
    .join('');
  const urlHtml = c.url
    ? `<a href="${escHtml(c.url)}" target="_blank" rel="noopener">${escHtml(c.url)}</a>`
    : '';

  return `
    <div class="shortlist-row tier-left-${c.tier?.toLowerCase()}">
      <span class="shortlist-rank">#${rank}</span>
      <div class="shortlist-info">
        <div class="shortlist-name-row">
          <strong>${escHtml(c.name)}</strong>
          ${platformBadges}
          <span class="tier-badge tier-${c.tier?.toLowerCase()}">${c.tier}-Tier</span>
        </div>
        <div class="shortlist-meta">
          ${c.followers ? fmtFollowers(c.followers) + ' followers' : ''}
          ${c.location  ? ' · ' + escHtml(c.location) : ''}
        </div>
        ${urlHtml ? `<div class="shortlist-url">${urlHtml}</div>` : ''}
        ${c.notes ? `<div class="shortlist-notes">${escHtml(c.notes)}</div>` : ''}
      </div>
      <div class="shortlist-score-col">
        <span class="score-big">${c.totalScore || 0}<span class="score-max"> / ${MAX_SCORE}</span></span>
      </div>
      <select class="status-select" data-setstatus="${c.id}">
        ${Object.entries(STATUS_LABELS).map(([v, l]) =>
          `<option value="${v}" ${c.status === v ? 'selected' : ''}>${l}</option>`
        ).join('')}
      </select>
    </div>
  `;
}

// ─── Outreach ─────────────────────────────────────────────────────────────────

function renderOutreach() {
  // Top 5 per category = 15 total outreach pool
  const pool = Object.keys(CATEGORIES).flatMap(key =>
    state.creators
      .filter(c => c.category === key && c.status !== 'declined')
      .sort((a, b) => {
        const to = { A: 0, B: 1, C: 2 };
        const td = (to[a.tier] ?? 3) - (to[b.tier] ?? 3);
        return td !== 0 ? td : (b.totalScore || 0) - (a.totalScore || 0);
      })
      .slice(0, 5)
  );

  const sent = pool.filter(c => ['outreached', 'accepted', 'declined'].includes(c.status)).length;

  document.getElementById('outreachCounter').innerHTML = `
    <span class="outreach-count">${sent}</span>
    <span class="outreach-total"> / ${WEEKLY_OUTREACH_TARGET} DMs</span>
  `;

  const rows = Object.entries(CATEGORIES).map(([key, label]) => {
    const catPool = pool.filter(c => c.category === key);
    if (!catPool.length) return `
      <div class="outreach-cat">
        <h3>${label}</h3>
        <p class="empty">No creators shortlisted yet. Add creators and score them to populate this list.</p>
      </div>
    `;
    return `
      <div class="outreach-cat">
        <h3>${label}</h3>
        ${catPool.map(c => `
          <div class="outreach-row status-row-${c.status}">
            <div class="outreach-info">
              <strong>${escHtml(c.name)}</strong>
              <span class="tier-badge tier-${c.tier?.toLowerCase()}">${c.tier}-Tier</span>
              ${c.url ? `<a href="${escHtml(c.url)}" target="_blank" rel="noopener" class="outreach-url">${escHtml(c.url)}</a>` : ''}
            </div>
            <select class="status-select" data-setstatus="${c.id}" onchange="handleOutreachStatus(this)">
              ${Object.entries(STATUS_LABELS).map(([v, l]) =>
                `<option value="${v}" ${c.status === v ? 'selected' : ''}>${l}</option>`
              ).join('')}
            </select>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');

  document.getElementById('outreachList').innerHTML = rows;
}

function handleOutreachStatus(sel) {
  setStatus(sel.dataset.setstatus, sel.value);
  renderOutreach();
}

// ─── Sharon Handoff Email ─────────────────────────────────────────────────────

document.getElementById('generateHandoff').addEventListener('click', () => {
  const card      = document.getElementById('handoffCard');
  const pre       = document.getElementById('handoffText');
  const weekLabel = getWeekLabel();

  const outreached = state.creators.filter(c =>
    ['outreached', 'accepted'].includes(c.status)
  );

  let email = `Subject: UGC Creator Outreach – Week of ${weekLabel}\n\n`;
  email += `Hi Sharon,\n\nHere is this week's UGC creator outreach summary. Please follow up on any acceptances and let me know if you need additional info.\n\n`;
  email += `Target: ${WEEKLY_OUTREACH_TARGET} DMs | Sent: ${outreached.length}\n`;
  email += `─`.repeat(60) + '\n\n';

  Object.entries(CATEGORIES).forEach(([key, label]) => {
    const catList = outreached.filter(c => c.category === key);
    email += `[ ${label.toUpperCase()} ]\n`;
    if (!catList.length) {
      email += `  (none this week)\n\n`;
      return;
    }
    catList.forEach((c, i) => {
      email += `\n  ${i + 1}. ${c.name}  |  ${c.tier}-Tier  |  Score: ${c.totalScore}/${MAX_SCORE}\n`;
      if (c.url)       email += `     Profile:   ${c.url}\n`;
      if (c.platforms?.length) email += `     Platforms: ${c.platforms.map(p => PLATFORM_LABELS[p]).join(', ')}\n`;
      if (c.followers) email += `     Followers: ${fmtFollowers(c.followers)}\n`;
      if (c.location)  email += `     Location:  ${c.location}\n`;
      if (c.gender)    email += `     Gender:    ${c.gender}\n`;
      email += `     Status:    ${STATUS_LABELS[c.status]}\n`;

      // Score breakdown
      email += `     Scores:    `;
      email += SCORE_CRITERIA.map(cr => `${cr.label} ${c.scores?.[cr.key] || 0}/5`).join(' | ');
      email += '\n';

      if (c.notes) email += `     Notes:     ${c.notes}\n`;
    });
    email += '\n';
  });

  email += `─`.repeat(60) + '\n';
  email += `Generated: ${new Date().toLocaleString('en-US')}\n`;
  email += `Arrangement: $200 raw UGC license (no posting required)\n`;

  pre.textContent = email;
  card.classList.remove('hidden');
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

document.getElementById('copyHandoff').addEventListener('click', function () {
  navigator.clipboard.writeText(document.getElementById('handoffText').textContent).then(() => {
    this.textContent = 'Copied!';
    setTimeout(() => { this.textContent = 'Copy to Clipboard'; }, 2000);
  });
});

// ─── Init ─────────────────────────────────────────────────────────────────────

loadState();
document.getElementById('weekLabel').textContent = getWeekLabel();
buildScoringGrid();
renderDashboard();
