/* Practice Lab front end. Student accounts and results are handled by Apps Script. */

const questionBank = [
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `bebras-${i + 1}`,
    competition: "bebras",
    paperNumber: i + 1,
    title: `Bebras Practice Paper ${i + 1}`,
    questions: [{
      prompt: "Placeholder question: replace this with a Bebras-style problem.",
      detail: "Read the task carefully, then choose the best answer.",
      diagramHtml: i === 0
        ? `<div class="diagram-box">
             <svg viewBox="0 0 420 105" role="img" aria-label="Connected nodes diagram">
               <line x1="85" y1="53" x2="210" y2="25" stroke="#c7c0f5" stroke-width="3"/>
               <line x1="85" y1="53" x2="210" y2="80" stroke="#c7c0f5" stroke-width="3"/>
               <line x1="210" y1="25" x2="335" y2="53" stroke="#c7c0f5" stroke-width="3"/>
               <line x1="210" y1="80" x2="335" y2="53" stroke="#c7c0f5" stroke-width="3"/>
               <g fill="#fff" stroke="#8068e8" stroke-width="3">
                 <circle cx="85" cy="53" r="17"/>
                 <circle cx="210" cy="25" r="17"/>
                 <circle cx="210" cy="80" r="17"/>
                 <circle cx="335" cy="53" r="17"/>
               </g>
               <g fill="#5144a4" font-size="12" font-family="sans-serif" text-anchor="middle">
                 <text x="85" y="57">A</text>
                 <text x="210" y="29">B</text>
                 <text x="210" y="84">C</text>
                 <text x="335" y="57">D</text>
               </g>
             </svg>
           </div>`
        : "",
      options: [
        "Option A - replace with an answer choice",
        "Option B - replace with an answer choice",
        "Option C - replace with an answer choice",
        "Option D - replace with an answer choice"
      ],
      correctIndex: 1,
      explanation: "Placeholder explanation: explain the key reasoning step and why the correct option works."
    }]
  })),

  ...Array.from({ length: 6 }, (_, i) => ({
    id: `ijio-${i + 1}`,
    competition: "ijio",
    paperNumber: i + 1,
    title: `IJIO Practice Paper ${i + 1}`,
    questions: [{
      prompt: "Placeholder question: replace this with an IJIO-style problem.",
      detail: "Choose the answer that best solves the problem.",
      diagramHtml: "",
      options: [
        "Option A - replace with an answer choice",
        "Option B - replace with an answer choice",
        "Option C - replace with an answer choice",
        "Option D - replace with an answer choice"
      ],
      correctIndex: 2,
      explanation: "Placeholder explanation: describe the reasoning behind the correct answer."
    }]
  }))
];

const loginForm = document.querySelector("#login-form");
const loginScreen = document.querySelector("#login-screen");
const app = document.querySelector("#app");
const bridgeFrame = document.querySelector("#backend-bridge");
const pendingRequests = new Map();

let bridgeReady = false;
let resolveBridgeReady;

const bridgeReadyPromise = new Promise(resolve => {
  resolveBridgeReady = resolve;
});

let studentName = "";
let sessionToken = "";
let practiceHistory = [];
let activePaper = null;
let questionIndex = 0;
let selectedIndex = null;
let answerSubmitted = false;
let paperCorrect = 0;
let paperAnswers = 0;
let paperFilter = "all";

function makeRequestId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function callBackend(payload) {
  return new Promise(async (resolve, reject) => {
    try {
      if (!bridgeReady) {
        await Promise.race([
          bridgeReadyPromise,
          new Promise((_, rejectTimeout) => {
            setTimeout(
              () => rejectTimeout(new Error("The data connection did not start. Reload the page and try again.")),
              15000
            );
          })
        ]);
      }

      const requestId = makeRequestId();
      const timeoutId = setTimeout(() => {
        pendingRequests.delete(requestId);
        reject(new Error("The server took too long to respond. Please try again."));
      }, 20000);

      pendingRequests.set(requestId, { resolve, reject, timeoutId });
      bridgeFrame.contentWindow.postMessage({ requestId, payload }, "*");
    } catch (error) {
      reject(error);
    }
  });
}

window.addEventListener("message", event => {
  if (event.source !== bridgeFrame.contentWindow) return;

  const message = event.data || {};

  if (message.bridgeReady) {
    bridgeReady = true;
    resolveBridgeReady();
    return;
  }

  const pending = pendingRequests.get(message.requestId);
  if (!pending) return;

  clearTimeout(pending.timeoutId);
  pendingRequests.delete(message.requestId);
  pending.resolve(message.result);
});

function pingBridge() {
  bridgeFrame.contentWindow.postMessage(
    { type: "practiceLabPing" },
    "*"
  );
}

bridgeFrame.addEventListener("load", pingBridge);

let pingAttempts = 0;
const pingTimer = setInterval(() => {
  if (bridgeReady || pingAttempts >= 30) {
    clearInterval(pingTimer);
    return;
  }

  pingAttempts++;
  pingBridge();
}, 500);

pingBridge();

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function displayStudent(name) {
  studentName = String(name || "Student").trim();
  const initial = studentName.charAt(0).toUpperCase() || "S";

  document.querySelector("#sidebar-student").textContent = studentName;
  document.querySelector("#welcome-name").textContent = studentName;
  document.querySelector("#avatar-initial").textContent = initial;
  document.querySelector("#top-avatar").textContent = initial;
}

async function login(username, password) {
  const result = await callBackend({ action: "login", username, password });

  if (!result || !result.ok) {
    throw new Error(result?.error || "Could not sign in.");
  }

  sessionToken = result.token;
  displayStudent(result.student.displayName);

  sessionStorage.setItem("practiceLabToken", sessionToken);
  sessionStorage.setItem("practiceLabStudent", JSON.stringify(result.student));

  const historyResult = await callBackend({
    action: "getHistory",
    token: sessionToken
  });

  if (!historyResult?.ok) {
    throw new Error(historyResult?.error || "Could not load your progress.");
  }

  practiceHistory = historyResult.history || [];
  loginScreen.hidden = true;
  app.hidden = false;
  showView("home");
  renderDashboard();
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const username = document.querySelector("#student-name").value.trim();
  const password = document.querySelector("#site-password").value;
  const error = document.querySelector("#login-error");
  const submitButton = loginForm.querySelector("button[type=submit]");

  error.textContent = "";
  submitButton.disabled = true;
  submitButton.textContent = "Signing in…";

  try {
    await login(username, password);
  } catch (err) {
    error.textContent = err.message || "Unable to sign in. Check your connection and try again.";
    document.querySelector("#site-password").focus();
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Enter the practice room →";
  }
});

async function resumeSession() {
  const savedToken = sessionStorage.getItem("practiceLabToken");
  const savedStudent = sessionStorage.getItem("practiceLabStudent");

  if (!savedToken || !savedStudent) return;

  try {
    const student = JSON.parse(savedStudent);
    const result = await callBackend({
      action: "getHistory",
      token: savedToken
    });

    if (!result?.ok) throw new Error("Session expired");

    sessionToken = savedToken;
    practiceHistory = result.history || [];
    displayStudent(student.displayName);
    loginScreen.hidden = true;
    app.hidden = false;
    showView("home");
    renderDashboard();
  } catch (error) {
    sessionStorage.removeItem("practiceLabToken");
    sessionStorage.removeItem("practiceLabStudent");
  }
}

function showView(viewName) {
  document.querySelectorAll(".view").forEach(view => {
    view.hidden = view.id !== `view-${viewName}`;
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.view === viewName ||
      (viewName === "quiz" && link.dataset.view === "papers")
    );
  });

  const labels = {
    home: "Overview",
    papers: "Practice papers",
    quiz: "Practice paper",
    records: "My progress"
  };

  document.querySelector("#current-breadcrumb").textContent =
    labels[viewName] || "Overview";
}

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    const view = link.dataset.view;
    showView(view);

    if (view === "papers") renderPapers();
    if (view === "records") renderRecords();
  });
});

document.querySelectorAll('[data-go="papers"]').forEach(button => {
  button.addEventListener("click", () => {
    showView("papers");
    renderPapers();
  });
});

document.querySelectorAll('[data-go="records"]').forEach(button => {
  button.addEventListener("click", () => {
    showView("records");
    renderRecords();
  });
});

document.querySelectorAll("[data-filter]").forEach(button => {
  button.addEventListener("click", () => {
    paperFilter = button.dataset.filter;
    showView("papers");
    renderPapers();
  });
});

document.querySelectorAll("[data-paper-filter]").forEach(button => {
  button.addEventListener("click", () => {
    paperFilter = button.dataset.paperFilter;
    renderPapers();
  });
});

function renderPapers() {
  document.querySelectorAll("[data-paper-filter]").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.paperFilter === paperFilter
    );
  });

  const papers = questionBank.filter(paper =>
    paperFilter === "all" || paper.competition === paperFilter
  );

  document.querySelector("#paper-grid").innerHTML = papers.map(paper => {
    const done = practiceHistory.some(item => item.paperId === paper.id);
    const isBebras = paper.competition === "bebras";

    return `
      <article class="paper-card">
        <div class="paper-card-top">
          <span class="pill ${isBebras ? "pill-violet" : "pill-orange"}">
            ${isBebras ? "BEBRAS" : "IJIO"}
          </span>
          <span class="paper-number">PAPER ${String(paper.paperNumber).padStart(2, "0")}</span>
        </div>
        <h3>${escapeHtml(paper.title)}</h3>
        <p>${paper.questions.length} placeholder question${paper.questions.length === 1 ? "" : "s"} · Multiple choice</p>
        <div class="paper-card-bottom">
          <span class="paper-status ${done ? "done" : ""}">
            ${done ? "Practised" : "Not started"}
          </span>
          <button class="button button-dark" data-start="${paper.id}">
            ${done ? "Try again" : "Open paper"} →
          </button>
        </div>
      </article>`;
  }).join("");

  document.querySelectorAll("[data-start]").forEach(button => {
    button.addEventListener("click", () => startPaper(button.dataset.start));
  });
}

function startPaper(paperId) {
  activePaper = questionBank.find(paper => paper.id === paperId);
  if (!activePaper) return;

  questionIndex = 0;
  selectedIndex = null;
  answerSubmitted = false;
  paperCorrect = 0;
  paperAnswers = 0;

  showView("quiz");
  renderQuestion();
}

function renderQuestion() {
  const question = activePaper.questions[questionIndex];
  const isBebras = activePaper.competition === "bebras";

  document.querySelector("#quiz-competition").textContent =
    isBebras ? "BEBRAS" : "IJIO";
  document.querySelector("#quiz-competition").className =
    `pill ${isBebras ? "pill-violet" : "pill-orange"}`;
  document.querySelector("#quiz-paper-name").textContent = activePaper.title;
  document.querySelector("#quiz-progress-label").textContent =
    `Question ${questionIndex + 1} of ${activePaper.questions.length}`;
  document.querySelector("#quiz-progress-bar").style.width =
    `${((questionIndex + 1) / activePaper.questions.length) * 100}%`;

  const feedback = document.querySelector("#feedback");
  feedback.hidden = true;
  feedback.className = "feedback";

  document.querySelector("#selection-hint").textContent =
    "Select one answer to continue.";
  document.querySelector("#submit-answer").textContent = "Submit answer →";
  document.querySelector("#submit-answer").disabled = false;

  const letters = ["A", "B", "C", "D", "E", "F"];

  document.querySelector("#quiz-body").innerHTML = `
    <div class="question-number">
      QUESTION ${String(questionIndex + 1).padStart(2, "0")}
    </div>
    <h1 class="question-title">${escapeHtml(question.prompt)}</h1>
    <p class="question-prompt">${escapeHtml(question.detail || "")}</p>
    ${question.diagramHtml || ""}
    <div class="answer-list">
      ${question.options.map((option, index) => `
        <button class="answer-option" data-option="${index}" type="button">
          <span class="option-letter">${letters[index] || index + 1}</span>
          <span>${escapeHtml(option)}</span>
        </button>
      `).join("")}
    </div>`;

  document.querySelectorAll("[data-option]").forEach(button => {
    button.addEventListener("click", () => {
      if (answerSubmitted) return;

      selectedIndex = Number(button.dataset.option);
      document.querySelectorAll("[data-option]").forEach(option => {
        option.classList.toggle("selected", option === button);
      });

      document.querySelector("#selection-hint").textContent =
        "Answer selected. Submit when ready.";
    });
  });
}

document.querySelector("#submit-answer").addEventListener("click", async () => {
  const button = document.querySelector("#submit-answer");

  if (answerSubmitted) {
    if (questionIndex < activePaper.questions.length - 1) {
      questionIndex++;
      selectedIndex = null;
      answerSubmitted = false;
      renderQuestion();
    } else {
      await finishPaper(button);
    }
    return;
  }

  if (selectedIndex === null) {
    document.querySelector("#selection-hint").textContent =
      "Choose an answer before submitting.";
    return;
  }

  const question = activePaper.questions[questionIndex];
  const correct = selectedIndex === question.correctIndex;

  answerSubmitted = true;
  paperAnswers++;
  if (correct) paperCorrect++;

  document.querySelectorAll("[data-option]").forEach((option, index) => {
    option.disabled = true;

    if (index === question.correctIndex) {
      option.classList.add("correct");
    } else if (index === selectedIndex) {
      option.classList.add("incorrect");
    }
  });

  const feedback = document.querySelector("#feedback");
  feedback.hidden = false;
  feedback.classList.add(correct ? "correct" : "incorrect");
  feedback.innerHTML = `
    <strong>${correct ? "Correct - nice work!" : "Not quite. Review the explanation."}</strong>
    ${escapeHtml(question.explanation)}
  `;

  document.querySelector("#selection-hint").textContent =
    questionIndex < activePaper.questions.length - 1
      ? "Review the explanation, then continue."
      : "Review the explanation, then finish the paper.";

  button.textContent =
    questionIndex < activePaper.questions.length - 1
      ? "Next question →"
      : "Finish paper →";
});

async function finishPaper(button) {
  button.disabled = true;
  document.querySelector("#selection-hint").textContent = "Saving your result…";

  const record = {
    paperId: activePaper.id,
    paperTitle: activePaper.title,
    competition: activePaper.competition,
    correct: paperCorrect,
    total: paperAnswers,
    date: new Date().toISOString()
  };

  try {
    const result = await callBackend({
      action: "saveResult",
      token: sessionToken,
      competition: record.competition,
      paperId: record.paperId,
      paperTitle: record.paperTitle,
      correct: record.correct,
      total: record.total
    });

    if (!result?.ok) {
      throw new Error(result?.error || "Could not save your result.");
    }

    practiceHistory.unshift(record);
    activePaper = null;
    showView("records");
    renderRecords();
  } catch (error) {
    document.querySelector("#selection-hint").textContent =
      error.message || "Could not save. Click Finish paper to try again.";
    button.disabled = false;
  }
}

function getStats() {
  const totalQuestions = practiceHistory.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  const correct = practiceHistory.reduce(
    (sum, item) => sum + Number(item.correct || 0),
    0
  );
  const distinctPapers = new Set(
    practiceHistory.map(item => item.paperId)
  ).size;

  return {
    history: practiceHistory,
    totalQuestions,
    correct,
    distinctPapers,
    accuracy: totalQuestions
      ? `${Math.round(correct / totalQuestions * 100)}%`
      : "-"
  };
}

function historyRow(item) {
  const label = item.competition === "bebras" ? "Bebras" : "IJIO";
  const accuracy = item.total
    ? Math.round(item.correct / item.total * 100)
    : 0;

  return `
    <div class="recent-row">
      <div>
        <div class="paper-title">${escapeHtml(item.paperTitle)}</div>
        <div class="paper-subtitle">
          ${label} · ${item.total} question${item.total === 1 ? "" : "s"}
        </div>
      </div>
      <span class="score-pill">
        ${item.correct}/${item.total} correct · ${accuracy}%
      </span>
      <span class="date-label">${new Date(item.date).toLocaleDateString()}</span>
    </div>`;
}

function renderDashboard() {
  const data = getStats();

  document.querySelector("#stat-papers").textContent = data.distinctPapers;
  document.querySelector("#stat-questions").textContent = data.totalQuestions;
  document.querySelector("#stat-accuracy").textContent = data.accuracy;
  document.querySelector("#recent-list").innerHTML = data.history.length
    ? data.history.slice(0, 3).map(historyRow).join("")
    : '<div class="empty-state">No practice yet. Choose a paper above to get started.</div>';
}

function renderRecords() {
  const data = getStats();

  document.querySelector("#records-papers").textContent = data.distinctPapers;
  document.querySelector("#records-questions").textContent = data.totalQuestions;
  document.querySelector("#records-accuracy").textContent = data.accuracy;
  document.querySelector("#records-list").innerHTML = data.history.length
    ? data.history.map(historyRow).join("")
    : '<div class="empty-state">Your completed papers will appear here.</div>';

  renderDashboard();
}

document.querySelector("#back-to-papers").addEventListener("click", () => {
  activePaper = null;
  showView("papers");
  renderPapers();
});

document.querySelector("#logout-button").addEventListener("click", () => {
  sessionStorage.removeItem("practiceLabToken");
  sessionStorage.removeItem("practiceLabStudent");

  studentName = "";
  sessionToken = "";
  practiceHistory = [];

  app.hidden = true;
  loginScreen.hidden = false;
  loginForm.reset();
});

resumeSession();
