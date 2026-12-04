// Change this demo password before sharing the site.
const CLASS_PASSWORD = "practice123";

// Each paper currently has one sample question.
// Add more question objects to a paper's questions array.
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
               <g fill="white" stroke="#8068e8" stroke-width="3">
                 <circle cx="85" cy="53" r="17"/><circle cx="210" cy="25" r="17"/>
                 <circle cx="210" cy="80" r="17"/><circle cx="335" cy="53" r="17"/>
               </g>
               <g fill="#5144a4" font-size="12" font-family="sans-serif" text-anchor="middle">
                 <text x="85" y="57">A</text><text x="210" y="29">B</text>
                 <text x="210" y="84">C</text><text x="335" y="57">D</text>
               </g>
             </svg>
           </div>`
        : "",
      options: [
        "Option A — replace with an answer choice",
        "Option B — replace with an answer choice",
        "Option C — replace with an answer choice",
        "Option D — replace with an answer choice"
      ],
      correctIndex: 1,
      explanation: "Placeholder explanation: explain the reasoning behind the correct option."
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
        "Option A — replace with an answer choice",
        "Option B — replace with an answer choice",
        "Option C — replace with an answer choice",
        "Option D — replace with an answer choice"
      ],
      correctIndex: 2,
      explanation: "Placeholder explanation: describe the reasoning behind the correct answer."
    }]
  }))
];

const storageKey = "practiceLabRecordsV1";
const loginForm = document.querySelector("#login-form");
const loginScreen = document.querySelector("#login-screen");
const app = document.querySelector("#app");

let studentName = "";
let activePaper = null;
let questionIndex = 0;
let selectedIndex = null;
let answerSubmitted = false;
let paperCorrect = 0;
let paperAnswers = 0;
let paperFilter = "all";

function readAllRecords() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}");
  } catch {
    return {};
  }
}

function getHistory() {
  const records = readAllRecords();
  return records[studentName.toLowerCase()]?.history || [];
}

function saveHistory(history) {
  const records = readAllRecords();
  records[studentName.toLowerCase()] = { displayName: studentName, history };
  localStorage.setItem(storageKey, JSON.stringify(records));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function displayStudent(name) {
  studentName = name.trim();
  const initial = studentName.charAt(0).toUpperCase() || "S";

  document.querySelector("#sidebar-student").textContent = studentName;
  document.querySelector("#welcome-name").textContent = studentName;
  document.querySelector("#avatar-initial").textContent = initial;
  document.querySelector("#top-avatar").textContent = initial;
}

loginForm.addEventListener("submit", event => {
  event.preventDefault();

  const name = document.querySelector("#student-name").value.trim();
  const password = document.querySelector("#site-password").value;
  const error = document.querySelector("#login-error");

  if (password !== CLASS_PASSWORD) {
    error.textContent = "That password does not match. Please try again.";
    return;
  }

  error.textContent = "";
  displayStudent(name);
  sessionStorage.setItem("practiceLabSession", name);
  loginScreen.hidden = true;
  app.hidden = false;
  showView("home");
  renderDashboard();
});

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

  document.querySelector("#current-breadcrumb").textContent = labels[viewName];
}

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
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
  const history = getHistory();

  document.querySelectorAll("[data-paper-filter]").forEach(button => {
    button.classList.toggle("selected", button.dataset.paperFilter === paperFilter);
  });

  const papers = questionBank.filter(paper =>
    paperFilter === "all" || paper.competition === paperFilter
  );

  document.querySelector("#paper-grid").innerHTML = papers.map(paper => {
    const done = history.some(item => item.paperId === paper.id);
    const isBebras = paper.competition === "bebras";

    return `
      <article class="paper-card">
        <span class="pill ${isBebras ? "pill-violet" : "pill-orange"}">
          ${isBebras ? "BEBRAS" : "IJIO"}
        </span>
        <h3>${paper.title}</h3>
        <p>${paper.questions.length} placeholder question(s) · Multiple choice</p>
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

  const progress = ((questionIndex + 1) / activePaper.questions.length) * 100;
  document.querySelector("#quiz-progress-bar").style.width = `${progress}%`;

  const feedback = document.querySelector("#feedback");
  feedback.hidden = true;
  feedback.className = "feedback";

  const letters = ["A", "B", "C", "D", "E", "F"];
  const diagram = question.diagramHtml || "";

  document.querySelector("#quiz-body").innerHTML = `
    <h1 class="question-title">${escapeHtml(question.prompt)}</h1>
    <p class="question-prompt">${escapeHtml(question.detail || "")}</p>
    ${diagram}
    <div class="answer-list">
      ${question.options.map((option, index) => `
        <button class="answer-option" data-option="${index}" type="button">
          <span class="option-letter">${letters[index] || index + 1}</span>
          <span>${escapeHtml(option)}</span>
        </button>
      `).join("")}
    </div>`;

  document.querySelector("#selection-hint").textContent =
    "Select one answer to continue.";
  document.querySelector("#submit-answer").textContent = "Submit answer →";

  document.querySelectorAll("[data-option]").forEach(button => {
    button.addEventListener("click", () => {
      if (answerSubmitted) return;

      selectedIndex = Number(button.dataset.option);
      document.querySelectorAll("[data-option]").forEach(option => {
        option.classList.toggle("selected", option === button);
      });
    });
  });
}

document.querySelector("#submit-answer").addEventListener("click", () => {
  const button = document.querySelector("#submit-answer");

  if (answerSubmitted) {
    if (questionIndex < activePaper.questions.length - 1) {
      questionIndex++;
      selectedIndex = null;
      answerSubmitted = false;
      renderQuestion();
    } else {
      finishPaper();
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
    if (index === question.correctIndex) option.classList.add("correct");
    else if (index === selectedIndex) option.classList.add("incorrect");
  });

  const feedback = document.querySelector("#feedback");
  feedback.hidden = false;
  feedback.classList.add(correct ? "correct" : "incorrect");
  feedback.innerHTML = `
    <strong>${correct ? "Correct — nice work!" : "Not quite. Review the explanation."}</strong>
    ${escapeHtml(question.explanation)}`;

  button.textContent =
    questionIndex < activePaper.questions.length - 1
      ? "Next question →"
      : "Finish paper →";
});

function finishPaper() {
  const history = getHistory();

  history.unshift({
    paperId: activePaper.id,
    paperTitle: activePaper.title,
    competition: activePaper.competition,
    correct: paperCorrect,
    total: paperAnswers,
    date: new Date().toISOString()
  });

  saveHistory(history);
  activePaper = null;
  showView("records");
  renderRecords();
}

function getStats() {
  const history = getHistory();
  const questions = history.reduce((sum, item) => sum + item.total, 0);
  const correct = history.reduce((sum, item) => sum + item.correct, 0);
  const papers = new Set(history.map(item => item.paperId)).size;

  return {
    history,
    questions,
    papers,
    accuracy: questions ? `${Math.round(correct / questions * 100)}%` : "—"
  };
}

function historyRow(item) {
  const accuracy = item.total
    ? Math.round(item.correct / item.total * 100)
    : 0;

  return `
    <div class="history-row">
      <strong>${escapeHtml(item.paperTitle)}</strong>
      <span>${item.correct}/${item.total} correct · ${accuracy}%</span>
      <small>${new Date(item.date).toLocaleDateString()}</small>
    </div>`;
}

function renderDashboard() {
  const stats = getStats();

  document.querySelector("#stat-papers").textContent = stats.papers;
  document.querySelector("#stat-questions").textContent = stats.questions;
  document.querySelector("#stat-accuracy").textContent = stats.accuracy;

  document.querySelector("#recent-list").innerHTML = stats.history.length
    ? stats.history.slice(0, 3).map(historyRow).join("")
    : '<div class="empty-state">No practice yet. Choose a paper to get started.</div>';
}

function renderRecords() {
  const stats = getStats();

  document.querySelector("#records-papers").textContent = stats.papers;
  document.querySelector("#records-questions").textContent = stats.questions;
  document.querySelector("#records-accuracy").textContent = stats.accuracy;

  document.querySelector("#records-list").innerHTML = stats.history.length
    ? stats.history.map(historyRow).join("")
    : '<div class="empty-state">Your completed papers will appear here.</div>';

  renderDashboard();
}

document.querySelector("#back-to-papers").addEventListener("click", () => {
  activePaper = null;
  showView("papers");
  renderPapers();
});

document.querySelector("#clear-records").addEventListener("click", () => {
  if (!getHistory().length) return;
  if (confirm("Clear this student's practice history on this device?")) {
    saveHistory([]);
    renderRecords();
  }
});

document.querySelector("#logout-button").addEventListener("click", () => {
  sessionStorage.removeItem("practiceLabSession");
  studentName = "";
  app.hidden = true;
  loginScreen.hidden = false;
  loginForm.reset();
});

const returningStudent = sessionStorage.getItem("practiceLabSession");
if (returningStudent) {
  displayStudent(returningStudent);
  loginScreen.hidden = true;
  app.hidden = false;
  showView("home");
  renderDashboard();
}
