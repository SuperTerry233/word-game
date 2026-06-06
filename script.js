const screens = {
  menu: document.querySelector("#menu-screen"),
  game: document.querySelector("#game-screen"),
  finish: document.querySelector("#finish-screen")
};

const modeNames = {
  "en-to-zh": "英译中",
  "zh-to-en": "中译英",
  mixed: "混合挑战"
};

const state = {
  mode: null,
  deck: [],
  availableWords: [],
  index: 0,
  revealed: false,
  direction: "en-to-zh",
  soundEnabled: true
};

const elements = {
  wordListOptions: document.querySelector("#word-list-options"),
  rangeStart: document.querySelector("#range-start"),
  rangeEnd: document.querySelector("#range-end"),
  selectionSummary: document.querySelector("#selection-summary"),
  selectAllButton: document.querySelector("#select-all-button"),
  clearAllButton: document.querySelector("#clear-all-button"),
  soundToggle: document.querySelector("#sound-toggle"),
  soundLabel: document.querySelector("#sound-label"),
  backButton: document.querySelector("#back-button"),
  restartButton: document.querySelector("#restart-button"),
  wordCard: document.querySelector("#word-card"),
  directionLabel: document.querySelector("#direction-label"),
  promptText: document.querySelector("#prompt-text"),
  answerText: document.querySelector("#answer-text"),
  hintText: document.querySelector("#hint-text"),
  speakButton: document.querySelector("#speak-button"),
  progressText: document.querySelector("#progress-text"),
  progressBar: document.querySelector("#progress-bar"),
  modeLabel: document.querySelector("#mode-label")
};

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = value;
  return node.innerHTML;
}

function cleanGrammarLabels(value) {
  return String(value || "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\b(?:SYN|OPP)\b\s+[A-Za-z ,/'-]+/gi, "")
    .replace(/\b(?:sth|sb|somebody|something)\b/gi, "")
    .replace(/\b(?:usually|often|especially)\s+(?:sing\.?|pl\.?|passive)\b/gi, "")
    .replace(/\b(?:sing\.?|pl\.?|U|C|I|T|BrE|NAmE)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isInvalidHeadword(word) {
  return /(?:SYN|OPP|sth|sb|yourself|somebody|something)/i.test(word)
    || /^(?:linking|not before|usually before|not usually before|only before|before noun|after noun)$/i.test(word)
    || /^(?:U|C|I|T|sing|pl|BrE|NAmE)$/i.test(word);
}

function sanitizeWord(item) {
  const word = String(item.word || "").trim();
  if (!word || isInvalidHeadword(word)) return null;
  const meanings = (item.meanings || [])
    .map(({ pos, meaning }) => ({
      pos: cleanGrammarLabels(pos),
      meaning: cleanGrammarLabels(meaning)
    }))
    .filter(({ pos, meaning }) => pos && meaning && /[\u4e00-\u9fff]/.test(meaning));
  return meanings.length ? { word, meanings } : null;
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function showScreen(name) {
  Object.entries(screens).forEach(([screenName, element]) => {
    element.classList.toggle("active", screenName === name);
  });
}

function selectedListIds() {
  return [...document.querySelectorAll("[data-list-id]:checked")].map((input) => input.dataset.listId);
}

function mergeSelectedWords() {
  const selected = new Set(selectedListIds());
  const merged = new Map();

  WORD_LISTS.filter((list) => selected.has(list.id)).forEach((list) => {
    list.words.forEach((item) => {
      const cleanedItem = sanitizeWord(item);
      if (!cleanedItem) return;
      const key = cleanedItem.word.toLowerCase();
      if (!merged.has(key)) {
        merged.set(key, { word: cleanedItem.word, meanings: [] });
      }
      const target = merged.get(key);
      cleanedItem.meanings.forEach((meaning) => {
        const exists = target.meanings.some((entry) => entry.pos === meaning.pos && entry.meaning === meaning.meaning);
        if (!exists) target.meanings.push(meaning);
      });
    });
  });

  return [...merged.values()];
}

function populateRangeSelect(select, words, selectedIndex) {
  select.innerHTML = words
    .map((item, index) => `<option value="${index}">${index + 1}. ${escapeHtml(item.word)}</option>`)
    .join("");
  select.value = String(Math.min(selectedIndex, Math.max(words.length - 1, 0)));
  select.disabled = words.length === 0;
}

function updateSelection({ preserveRange = false } = {}) {
  const previousStart = preserveRange ? Number(elements.rangeStart.value) || 0 : 0;
  const previousEnd = preserveRange ? Number(elements.rangeEnd.value) || 0 : Number.MAX_SAFE_INTEGER;
  state.availableWords = mergeSelectedWords();

  populateRangeSelect(elements.rangeStart, state.availableWords, previousStart);
  populateRangeSelect(elements.rangeEnd, state.availableWords, Math.min(previousEnd, state.availableWords.length - 1));

  if (state.availableWords.length === 0) {
    elements.selectionSummary.textContent = "请至少选择一个单词表。";
    return;
  }
  updateRangeSummary();
}

function selectedRangeWords() {
  if (state.availableWords.length === 0) return [];
  const start = Number(elements.rangeStart.value);
  const end = Number(elements.rangeEnd.value);
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  return state.availableWords.slice(low, high + 1);
}

function updateRangeSummary() {
  const count = selectedRangeWords().length;
  elements.selectionSummary.textContent = `已选择 ${selectedListIds().length} 个单词表，本轮考察 ${count} 个不重复单词。`;
}

function renderLibraryOptions() {
  elements.wordListOptions.innerHTML = WORD_LISTS.map((list, index) => `
    <label class="list-option">
      <input type="checkbox" data-list-id="${escapeHtml(list.id)}" ${index === 0 ? "checked" : ""}>
      <span>
        <strong>${escapeHtml(list.name)}</strong>
        <small>${list.words.length} 个词条</small>
      </span>
    </label>
  `).join("");

  document.querySelectorAll("[data-list-id]").forEach((input) => {
    input.addEventListener("change", () => updateSelection());
  });
  updateSelection();
}

function currentWord() {
  return state.deck[state.index];
}

function formatMeanings(item) {
  return item.meanings
    .map(({ pos, meaning }) => `<span class="meaning-row"><strong>${escapeHtml(pos)}</strong><span>${escapeHtml(meaning)}</span></span>`)
    .join("");
}

function formatPartsOfSpeech(item) {
  return [...new Set(item.meanings.map(({ pos }) => pos))].join(" / ");
}

function wordSizeClass(word) {
  const longestPart = String(word).split(/\s+/).reduce((max, part) => Math.max(max, part.length), 0);
  if (longestPart >= 15) return "word-size-xl";
  if (longestPart >= 12) return "word-size-lg";
  if (longestPart >= 9) return "word-size-md";
  return "word-size-normal";
}

function resetWordSizeClasses() {
  elements.promptText.classList.remove("word-size-normal", "word-size-md", "word-size-lg", "word-size-xl");
  elements.answerText.classList.remove("word-size-normal", "word-size-md", "word-size-lg", "word-size-xl");
}

function fitEnglishWord(selector) {
  const wordElement = document.querySelector(selector);
  if (!wordElement) return;

  wordElement.style.fontSize = "";
  wordElement.style.whiteSpace = "nowrap";
  wordElement.style.width = "max-content";
  wordElement.style.maxWidth = "none";

  const cardWidth = elements.wordCard.clientWidth;
  const availableWidth = Math.max(cardWidth - 80, 180);
  let fontSize = Number.parseFloat(window.getComputedStyle(wordElement).fontSize);

  while (wordElement.scrollWidth > availableWidth && fontSize > 24) {
    fontSize -= 2;
    wordElement.style.fontSize = `${fontSize}px`;
  }

  wordElement.style.width = "";
  wordElement.style.maxWidth = "100%";
}

function fitCurrentEnglishWord() {
  window.requestAnimationFrame(() => {
    if (state.direction === "en-to-zh") {
      fitEnglishWord(".prompt-word");
    } else if (state.revealed) {
      fitEnglishWord(".answer-word");
    }
  });
}

function chooseDirection() {
  return state.mode === "mixed" ? (Math.random() < 0.5 ? "en-to-zh" : "zh-to-en") : state.mode;
}

function startGame(mode) {
  const words = selectedRangeWords();
  if (words.length === 0) {
    window.alert("请至少选择一个单词表和一个考察单词。");
    return;
  }
  stopSpeech();
  state.mode = mode;
  state.deck = shuffle(words);
  state.index = 0;
  elements.modeLabel.textContent = modeNames[mode];
  showScreen("game");
  renderWord();
}

function renderWord() {
  stopSpeech();
  const item = currentWord();
  state.revealed = false;
  state.direction = chooseDirection();
  elements.progressText.textContent = `${state.index + 1} / ${state.deck.length}`;
  elements.progressBar.style.width = `${((state.index + 1) / state.deck.length) * 100}%`;
  elements.answerText.classList.remove("visible");
  resetWordSizeClasses();

  if (state.direction === "en-to-zh") {
    elements.directionLabel.textContent = "ENGLISH → 中文";
    elements.promptText.innerHTML = `<span class="prompt-word">${escapeHtml(item.word)}</span><span class="prompt-pos">${escapeHtml(formatPartsOfSpeech(item))}</span>`;
    elements.promptText.classList.remove("chinese");
    elements.promptText.classList.add(wordSizeClass(item.word));
    elements.answerText.innerHTML = formatMeanings(item);
    elements.hintText.textContent = "想好后，点击卡片查看词性和中文释义";
    elements.speakButton.disabled = false;
    fitCurrentEnglishWord();
    speakCurrentWord();
  } else {
    elements.directionLabel.textContent = "中文 → ENGLISH";
    elements.promptText.innerHTML = formatMeanings(item);
    elements.promptText.classList.add("chinese");
    elements.answerText.innerHTML = `<span class="answer-word">${escapeHtml(item.word)}</span><span class="answer-pos">${escapeHtml(formatPartsOfSpeech(item))}</span>`;
    elements.answerText.classList.add(wordSizeClass(item.word));
    elements.hintText.textContent = "想好后，点击卡片查看英文和词性";
    elements.speakButton.disabled = true;
  }
}

function revealAnswer() {
  state.revealed = true;
  elements.answerText.classList.add("visible");
  elements.speakButton.disabled = false;
  elements.hintText.textContent = "再次点击卡片，进入下一个单词";
  fitCurrentEnglishWord();
  speakCurrentWord();
}

function advanceWord() {
  if (state.index >= state.deck.length - 1) {
    stopSpeech();
    showScreen("finish");
    speakText("Congratulations! You finished every word. Great job!");
    return;
  }
  state.index += 1;
  renderWord();
}

function speakText(text) {
  if (!state.soundEnabled || !("speechSynthesis" in window)) return;
  stopSpeech();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

function speakCurrentWord() {
  if (currentWord()) speakText(currentWord().word);
}

function stopSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => startGame(button.dataset.mode)));
elements.wordCard.addEventListener("click", () => state.revealed ? advanceWord() : revealAnswer());
elements.backButton.addEventListener("click", () => { stopSpeech(); showScreen("menu"); });
elements.restartButton.addEventListener("click", () => { stopSpeech(); showScreen("menu"); });
elements.speakButton.addEventListener("click", speakCurrentWord);
elements.rangeStart.addEventListener("change", updateRangeSummary);
elements.rangeEnd.addEventListener("change", updateRangeSummary);
elements.selectAllButton.addEventListener("click", () => {
  document.querySelectorAll("[data-list-id]").forEach((input) => { input.checked = true; });
  updateSelection();
});
elements.clearAllButton.addEventListener("click", () => {
  document.querySelectorAll("[data-list-id]").forEach((input) => { input.checked = false; });
  updateSelection();
});
elements.soundToggle.addEventListener("click", () => {
  state.soundEnabled = !state.soundEnabled;
  elements.soundToggle.setAttribute("aria-pressed", String(state.soundEnabled));
  elements.soundLabel.textContent = state.soundEnabled ? "语音开启" : "语音关闭";
  if (!state.soundEnabled) stopSpeech();
});

window.addEventListener("resize", fitCurrentEnglishWord);

renderLibraryOptions();
