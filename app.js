'use strict';

// ─── Financial Calculation Engine ───────────────────────────────────────────

/**
 * Calculate the required monthly savings (PMT) to reach a future value.
 *
 * Formula: FV = PV*(1+r)^n + PMT*[((1+r)^n - 1)/r]
 * Solving for PMT: PMT = (FV - PV*(1+r)^n) * r / ((1+r)^n - 1)
 *
 * @param {number} currentSavings  - Present value (PV)
 * @param {number} targetAmount    - Future value (FV)
 * @param {number} annualReturnPct - Annual return rate as a percentage
 * @param {number} months          - Number of months to invest
 * @returns {number} Required monthly contribution
 */
function calcRequiredMonthlySavings(currentSavings, targetAmount, annualReturnPct, months) {
  if (months <= 0) return NaN;

  const r = annualReturnPct / 100 / 12; // monthly rate

  if (r === 0) {
    // No interest: linear savings
    return (targetAmount - currentSavings) / months;
  }

  const growth = Math.pow(1 + r, months);
  const pvGrown = currentSavings * growth;

  if (pvGrown >= targetAmount) {
    // Current savings already exceed target with compound growth — no contributions needed
    return 0;
  }

  return (targetAmount - pvGrown) * r / (growth - 1);
}

/**
 * Build a year-by-year projection of savings.
 *
 * @param {number} currentSavings
 * @param {number} monthlyContribution
 * @param {number} annualReturnPct
 * @param {number} years
 * @param {number} startAge
 * @returns {Array<Object>} One entry per year
 */
function buildYearlyProjection(currentSavings, monthlyContribution, annualReturnPct, years, startAge) {
  const r = annualReturnPct / 100 / 12;
  const rows = [];
  let balance = currentSavings;
  let totalContributed = currentSavings;
  const currentYear = new Date().getFullYear();

  for (let y = 1; y <= years; y++) {
    const openingBalance = balance;
    let yearlyContribution = 0;
    let yearlyReturns = 0;

    for (let m = 0; m < 12; m++) {
      const monthReturn = balance * r;
      yearlyReturns += monthReturn;
      balance += monthReturn + monthlyContribution;
      yearlyContribution += monthlyContribution;
    }

    totalContributed += yearlyContribution;
    const totalReturns = balance - totalContributed;

    rows.push({
      age: startAge + y,
      year: currentYear + y,
      monthlyContribution,
      yearlyContribution,
      totalContributed,
      totalReturns: Math.max(0, totalReturns),
      balance,
    });
  }

  return rows;
}

/**
 * Format a number as a US dollar string.
 */
function fmt(n) {
  if (!isFinite(n)) return '—';
  return '$' + Math.round(n).toLocaleString('en-US');
}

/**
 * Format a percentage.
 */
function fmtPct(n) {
  return n.toFixed(1) + '%';
}

// ─── Chart ────────────────────────────────────────────────────────────────

let chartInstance = null;

function renderChart(rows, targetAmount) {
  const ctx = document.getElementById('savingsChart').getContext('2d');

  const labels = rows.map(r => `Age ${r.age} (${r.year})`);
  const balances = rows.map(r => Math.round(r.balance));
  const contributed = rows.map(r => Math.round(r.totalContributed));
  const targetLine = rows.map(() => Math.round(targetAmount));

  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Projected Total Savings',
          data: balances,
          borderColor: '#4f46e5',
          backgroundColor: 'rgba(79, 70, 229, 0.08)',
          fill: true,
          tension: 0.3,
          pointRadius: rows.length > 30 ? 0 : 3,
        },
        {
          label: 'Total Contributed',
          data: contributed,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          fill: true,
          tension: 0.3,
          pointRadius: rows.length > 30 ? 0 : 3,
        },
        {
          label: 'Target',
          data: targetLine,
          borderColor: '#ef4444',
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${fmt(ctx.raw)}`,
          },
        },
      },
      scales: {
        y: {
          ticks: {
            callback: v => {
              if (v >= 1_000_000) return '$' + (v / 1_000_000).toFixed(1) + 'M';
              if (v >= 1_000) return '$' + (v / 1_000).toFixed(0) + 'K';
              return '$' + v;
            },
          },
        },
      },
    },
  });
}

// ─── UI Rendering ────────────────────────────────────────────────────────────

function renderSummaryCards(data) {
  const { monthlyNeeded, years, targetAmount, monthlyIncome, monthlyExpenses,
          currentSavings, annualReturn, finalBalance, totalContributed } = data;

  const disposable = monthlyIncome - monthlyExpenses;
  const savingsRate = monthlyIncome > 0 ? (monthlyNeeded / monthlyIncome) * 100 : 0;
  const investmentGrowth = finalBalance - totalContributed;

  const cards = [
    {
      label: 'Monthly Savings Needed',
      value: fmt(monthlyNeeded),
      sub: `${fmtPct(savingsRate)} of your income`,
      color: monthlyNeeded > disposable ? 'red' : 'green',
      icon: '💰',
    },
    {
      label: 'Time to Goal',
      value: `${years} years`,
      sub: `${years * 12} monthly contributions`,
      color: 'blue',
      icon: '⏱',
    },
    {
      label: 'Target Amount',
      value: fmt(targetAmount),
      sub: `Starting from ${fmt(currentSavings)}`,
      color: 'purple',
      icon: '🎯',
    },
    {
      label: 'Investment Growth',
      value: fmt(investmentGrowth),
      sub: `${fmtPct(annualReturn)}% annual return`,
      color: 'teal',
      icon: '📈',
    },
  ];

  const container = document.getElementById('summaryCards');
  container.innerHTML = cards.map(c => `
    <div class="summary-card card color-${c.color}">
      <div class="card-icon">${c.icon}</div>
      <div class="card-value">${c.value}</div>
      <div class="card-label">${c.label}</div>
      <div class="card-sub">${c.sub}</div>
    </div>
  `).join('');
}

function renderBudgetAnalysis(data) {
  const { monthlyIncome, monthlyExpenses, monthlyNeeded } = data;
  const disposable = monthlyIncome - monthlyExpenses;
  const remaining = disposable - monthlyNeeded;
  const isAffordable = remaining >= 0;

  const incomeBarW = 100;
  const expensesBarW = monthlyIncome > 0 ? Math.min(100, (monthlyExpenses / monthlyIncome) * 100) : 0;
  const savingsBarW = monthlyIncome > 0 ? Math.min(100, (monthlyNeeded / monthlyIncome) * 100) : 0;

  document.getElementById('budgetAnalysis').innerHTML = `
    <div class="budget-row">
      <span class="budget-label">Monthly Income</span>
      <span class="budget-amount">${fmt(monthlyIncome)}</span>
    </div>
    <div class="budget-bar-track"><div class="budget-bar income" style="width:${incomeBarW}%"></div></div>

    <div class="budget-row">
      <span class="budget-label">Monthly Expenses</span>
      <span class="budget-amount">${fmt(monthlyExpenses)}</span>
    </div>
    <div class="budget-bar-track"><div class="budget-bar expenses" style="width:${expensesBarW}%"></div></div>

    <div class="budget-row">
      <span class="budget-label">Required Savings</span>
      <span class="budget-amount">${fmt(monthlyNeeded)}</span>
    </div>
    <div class="budget-bar-track"><div class="budget-bar savings" style="width:${savingsBarW}%"></div></div>

    <div class="budget-divider"></div>
    <div class="budget-row ${isAffordable ? 'positive' : 'negative'}">
      <span class="budget-label"><strong>${isAffordable ? 'Remaining Each Month' : 'Monthly Shortfall'}</strong></span>
      <span class="budget-amount"><strong>${fmt(Math.abs(remaining))}</strong></span>
    </div>
    ${!isAffordable ? `<p class="warning-text">Your required savings exceeds your disposable income. Consider adjusting your target, extending your timeline, or finding ways to increase income or reduce expenses.</p>` : ''}
  `;
}

function renderRecommendations(data) {
  const { monthlyNeeded, monthlyIncome, monthlyExpenses, years, annualReturn,
          targetAmount, currentSavings, savingsRate } = data;
  const disposable = monthlyIncome - monthlyExpenses;
  const tips = [];

  if (monthlyNeeded > disposable) {
    const shortfall = monthlyNeeded - disposable;
    tips.push(`<span class="tag tag-red">Action Required</span> You're short by <strong>${fmt(shortfall)}/month</strong>. Consider extending your timeline, increasing income, or reducing target.`);
  }

  if (savingsRate > 30) {
    tips.push(`<span class="tag tag-orange">High Rate</span> Saving ${fmtPct(savingsRate)} of income is ambitious. Build a 3–6 month emergency fund first if you haven't already.`);
  } else if (savingsRate <= 20) {
    tips.push(`<span class="tag tag-green">On Track</span> Saving ${fmtPct(savingsRate)} of income is achievable. Automate contributions on payday to stay consistent.`);
  }

  if (annualReturn >= 7) {
    tips.push(`<span class="tag tag-blue">Investment</span> A ${fmtPct(annualReturn)} return requires stock market exposure. Consider low-cost index funds (e.g. S&P 500 ETFs). Past returns don't guarantee future results.`);
  }

  if (currentSavings === 0) {
    tips.push(`<span class="tag tag-purple">Start</span> Even a small initial deposit matters — it starts the compound growth clock immediately.`);
  }

  const taxAdvantaged = [];
  if (monthlyIncome > 0) taxAdvantaged.push('401(k) or 403(b) up to employer match first');
  taxAdvantaged.push('Max out an IRA ($7,000/year in 2024)');
  if (taxAdvantaged.length > 0) {
    tips.push(`<span class="tag tag-indigo">Tax Savings</span> Prioritize tax-advantaged accounts: ${taxAdvantaged.join(', ')}.`);
  }

  tips.push(`<span class="tag tag-teal">Compounding</span> <strong>${fmtPct((1 - (data.totalContributed / data.finalBalance)) * 100)}</strong> of your final balance will come from investment returns — compounding is working for you.`);

  const list = document.getElementById('recommendations');
  list.innerHTML = tips.map(t => `<li>${t}</li>`).join('');
}

function renderBreakdownTable(rows, targetAmount) {
  const tbody = document.getElementById('breakdownBody');
  tbody.innerHTML = rows.map(r => {
    const progress = Math.min(100, (r.balance / targetAmount) * 100);
    const reached = r.balance >= targetAmount;
    return `
      <tr class="${reached ? 'goal-reached' : ''}">
        <td>${r.age}</td>
        <td>${r.year}</td>
        <td>${fmt(r.monthlyContribution)}</td>
        <td>${fmt(r.totalContributed)}</td>
        <td>${fmt(r.totalReturns)}</td>
        <td><strong>${fmt(r.balance)}</strong></td>
        <td>
          <div class="progress-bar-track">
            <div class="progress-bar-fill" style="width:${progress}%"></div>
          </div>
          <span class="progress-label">${progress.toFixed(0)}%</span>
        </td>
      </tr>
    `;
  }).join('');
}

// ─── Form Handler ────────────────────────────────────────────────────────────

document.getElementById('plannerForm').addEventListener('submit', function (e) {
  e.preventDefault();

  const currentAge     = parseInt(document.getElementById('currentAge').value, 10);
  const targetAge      = parseInt(document.getElementById('targetAge').value, 10);
  const currentSavings = parseFloat(document.getElementById('currentSavings').value);
  const targetAmount   = parseFloat(document.getElementById('targetAmount').value);
  const monthlyIncome  = parseFloat(document.getElementById('monthlyIncome').value);
  const monthlyExpenses= parseFloat(document.getElementById('monthlyExpenses').value);
  const annualReturn   = parseFloat(document.getElementById('annualReturn').value);
  const inflationRate  = parseFloat(document.getElementById('inflationRate').value);

  // Validation
  if (targetAge <= currentAge) {
    alert('Target age must be greater than current age.');
    return;
  }
  if (targetAmount <= currentSavings) {
    alert('Target amount must be greater than your current savings.');
    return;
  }

  const years  = targetAge - currentAge;
  const months = years * 12;

  // Inflation-adjusted return
  const realReturn    = ((1 + annualReturn / 100) / (1 + inflationRate / 100) - 1) * 100;
  const monthlyNeeded = calcRequiredMonthlySavings(currentSavings, targetAmount, annualReturn, months);
  const rows          = buildYearlyProjection(currentSavings, monthlyNeeded, annualReturn, years, currentAge);

  const finalRow       = rows[rows.length - 1];
  const finalBalance   = finalRow ? finalRow.balance : currentSavings;
  const totalContributed = finalRow ? finalRow.totalContributed : currentSavings;
  const savingsRate    = monthlyIncome > 0 ? (monthlyNeeded / monthlyIncome) * 100 : 0;

  const data = {
    currentAge, targetAge, currentSavings, targetAmount,
    monthlyIncome, monthlyExpenses, annualReturn, inflationRate,
    realReturn, years, months, monthlyNeeded, rows,
    finalBalance, totalContributed, savingsRate,
  };

  // Render results
  renderSummaryCards(data);
  renderBudgetAnalysis(data);
  renderRecommendations(data);
  renderBreakdownTable(rows, targetAmount);
  renderChart(rows, targetAmount);

  // Show results section
  const resultsEl = document.getElementById('results');
  resultsEl.classList.remove('hidden');
  resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
