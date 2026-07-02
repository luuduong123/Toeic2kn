// Application State Management
let currentQuestionIndex = 0;
let filteredQuestions = [];
let score = 0;
let completedCount = 0;
let answeredMap = {}; // Tracks questionId -> { chosen: string, isCorrect: boolean }
let activeTab = 'quiz'; // 'quiz' or 'library'
let currentTopicFilter = 'all';
let currentTheme = 'dark';

// DOM Elements
const scoreDisplay = document.getElementById('score-display');
const completedDisplay = document.getElementById('completed-display');
const progressPercent = document.getElementById('progress-percent');
const progressFill = document.getElementById('progress-fill');
const startIndexInput = document.getElementById('start-index-input');
const totalQuestionsLbl = document.getElementById('total-questions-lbl');
const topicFilter = document.getElementById('topic-filter');
const questionNumberBadge = document.getElementById('question-number-badge');
const topicBadge = document.getElementById('topic-badge');
const focusWord = document.getElementById('focus-word');
const focusPos = document.getElementById('focus-pos');
const questionSentence = document.getElementById('question-sentence');
const optionsContainer = document.getElementById('options-container');
const explanationBox = document.getElementById('explanation-box');
const explanationText = document.getElementById('explanation-text');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnPronounceWord = document.getElementById('btn-pronounce-word');
const btnPronounceSentence = document.getElementById('btn-pronounce-sentence');
const voiceSelect = document.getElementById('voice-select');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const btnJump = document.getElementById('btn-jump');
const vietTranslation = document.getElementById('viet-translation');
const vocabVietMeaning = document.getElementById('vocab-viet-meaning');

// Tab toggles
const tabQuiz = document.getElementById('tab-quiz');
const tabLibrary = document.getElementById('tab-library');
const quizSection = document.getElementById('quiz-section');
const librarySection = document.getElementById('library-section');

// Library elements
const librarySearch = document.getElementById('library-search');
const libraryTopicSelect = document.getElementById('library-topic-select');
const libraryTopicsList = document.getElementById('library-topics-list');

// Sound synthesis using AudioContext for 100% reliable offline sounds
function playSound(isCorrect) {
  try {
    const audioEl = document.getElementById(isCorrect ? 'audio-correct' : 'audio-incorrect');
    if (audioEl && audioEl.play) {
      audioEl.currentTime = 0;
      audioEl.play().catch(() => playSynthesizedSound(isCorrect));
    } else {
      playSynthesizedSound(isCorrect);
    }
  } catch (e) {
    playSynthesizedSound(isCorrect);
  }
}

function playSynthesizedSound(isCorrect) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    if (isCorrect) {
      // High-pitched pleasant double chime
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.start();
      
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.12); // G5
      gain.gain.setValueAtTime(0.08, ctx.currentTime + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.stop(ctx.currentTime + 0.35);
    } else {
      // Low buzzy error sound
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      
      osc.frequency.setValueAtTime(130, ctx.currentTime + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    }
  } catch (e) {
    console.log("AudioContext synthesis failed", e);
  }
}

// Text to Speech Pronunciation using Web Speech API
let voices = [];
function populateVoices() {
  if (typeof speechSynthesis === 'undefined') return;
  voices = speechSynthesis.getVoices();
  
  voiceSelect.innerHTML = '<option value="">Mặc định (Tiếng Anh)</option>';
  
  // Filter for English speaking voices
  const englishVoices = voices.filter(v => v.lang.startsWith('en'));
  
  englishVoices.forEach(voice => {
    const option = document.createElement('option');
    option.value = voice.name;
    option.textContent = `${voice.name} (${voice.lang})`;
    
    // Choose natural sounding voices by default if available
    if (voice.name.includes('Natural') || voice.name.includes('Google') || voice.name.includes('David')) {
      option.selected = true;
    }
    voiceSelect.appendChild(option);
  });
}

if (typeof speechSynthesis !== 'undefined') {
  if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = populateVoices;
  }
  populateVoices();
}

// Speak a single piece of text with selected voice
function speakText(text, rate, onEndCallback) {
  if (typeof speechSynthesis === 'undefined') return;
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate = rate || 0.9;
  const selectedVoiceName = voiceSelect.value;
  if (selectedVoiceName) {
    const v = voices.find(v => v.name === selectedVoiceName);
    if (v) utt.voice = v;
  }
  if (onEndCallback) utt.onend = onEndCallback;
  speechSynthesis.speak(utt);
}

// Button: read only the tested term (word or synonym)
function handlePronounceWordClick() {
  if (filteredQuestions.length === 0) return;
  if (speechSynthesis.speaking) speechSynthesis.cancel();
  const q = filteredQuestions[currentQuestionIndex];
  btnPronounceWord.classList.add('speaking');
  speakText(q.testedTerm, 0.8, () => btnPronounceWord.classList.remove('speaking'));
}

// Button: read full question sentence (blank filled with correct answer)
function handlePronounceSentenceClick() {
  if (filteredQuestions.length === 0) return;
  if (speechSynthesis.speaking) speechSynthesis.cancel();
  const q = filteredQuestions[currentQuestionIndex];
  const sentenceText = q.question.replace('_______', q.answer);
  btnPronounceSentence.classList.add('speaking');
  speakText(sentenceText, 0.9, () => btnPronounceSentence.classList.remove('speaking'));
}

// Populate Topic Selectors & Filter
function initTopicFilters() {
  // Clear lists
  topicFilter.innerHTML = '<option value="all">Tất cả chủ đề</option>';
  libraryTopicSelect.innerHTML = '<option value="all">Tất cả chủ đề</option>';
  
  vocabularyData.forEach(topic => {
    const optionText = `Chủ đề ${topic.id}: ${topic.name}`;
    
    // Add to quiz filter
    const optQuiz = document.createElement('option');
    optQuiz.value = topic.id;
    optQuiz.textContent = optionText;
    topicFilter.appendChild(optQuiz);
    
    // Add to library filter
    const optLib = document.createElement('option');
    optLib.value = topic.id;
    optLib.textContent = optionText;
    libraryTopicSelect.appendChild(optLib);
  });
}

// Initialize and Filter Questions
function applyQuizFilter() {
  const selectedTopic = topicFilter.value;
  
  if (selectedTopic === 'all') {
    filteredQuestions = [...quizQuestions];
  } else {
    const topicId = parseInt(selectedTopic);
    filteredQuestions = quizQuestions.filter(q => q.topicId === topicId);
  }
  
  totalQuestionsLbl.textContent = filteredQuestions.length;
  startIndexInput.max = filteredQuestions.length;
  
  // Reset index to start of filtered set
  currentQuestionIndex = 0;
  loadQuestion();
}

// Load current question to UI
function loadQuestion() {
  if (filteredQuestions.length === 0) {
    questionSentence.innerHTML = `<span style="color: var(--text-muted)">Không có câu hỏi phù hợp. Vui lòng đổi bộ lọc.</span>`;
    optionsContainer.innerHTML = '';
    explanationBox.classList.remove('active');
    btnPrev.disabled = true;
    btnNext.disabled = true;
    return;
  }
  
  const question = filteredQuestions[currentQuestionIndex];
  
  // Top badges
  questionNumberBadge.textContent = `Câu ${currentQuestionIndex + 1} / ${filteredQuestions.length}`;
  topicBadge.textContent = `Chủ đề ${question.topicId}: ${question.topicName}`;

  // Question text
  questionSentence.textContent = question.question;

  // Check if this question is already answered
  const previousAnswer = answeredMap[question.id];

  // ── Vocab focus-box: chỉ hiện từ sau khi người dùng đã trả lời ──────────
  if (previousAnswer) {
    // Đã trả lời → hiện từ vựng thật và loại từ
    focusWord.textContent = question.testedTerm;
    focusWord.classList.remove('word-hidden');
    focusPos.textContent = `(${question.pos})`;
    focusPos.style.visibility = 'visible';
    // Enable nút phát âm từ
    btnPronounceWord.disabled = false;
    btnPronounceWord.classList.remove('btn-disabled');
  } else {
    // Chưa trả lời → ẩn từ vựng, hiện dấu "???"
    focusWord.textContent = '???';
    focusWord.classList.add('word-hidden');
    focusPos.textContent = '';
    focusPos.style.visibility = 'hidden';
    // Disable nút phát âm từ (chỉ disable từ, câu vẫn OK)
    btnPronounceWord.disabled = true;
    btnPronounceWord.classList.add('btn-disabled');
  }

  // ── Explanation box + Vietnamese translation ──────────────────────────
  // Only show if this question was already answered (restoring state)
  if (previousAnswer) {
    // Restore explanation
    explanationBox.classList.add('active');
    explanationText.textContent = question.explanation;
    // Restore viet meaning
    if (vocabVietMeaning && question.vietDef) showVietMeaning(question);
    // Restore Vietnamese sentence translation
    if (vietTranslation && question.vietSentence) {
      const highlighted = question.vietSentence
        .replace('<word>', '<mark class="viet-answer-highlight">')
        .replace('</word>', '</mark>');
      vietTranslation.innerHTML = '🇻🇳 ' + highlighted;
      vietTranslation.style.display = 'block';
    }
  } else {
    // Fresh question — hide everything
    explanationBox.classList.remove('active');
    explanationText.textContent = '';
    if (vocabVietMeaning) vocabVietMeaning.innerHTML = '';
    if (vietTranslation) {
      vietTranslation.innerHTML = '';
      vietTranslation.style.display = 'none';
    }
  }

  // Render options buttons
  optionsContainer.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D'];

  question.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.innerHTML = `<strong>${letters[idx]}.</strong> ${opt}`;
    btn.dataset.optionValue = opt;
    
    if (!previousAnswer) {
      btn.addEventListener('click', () => handleOptionClick(btn, opt, question));
    } else {
      btn.disabled = true;
      if (opt === question.answer) {
        btn.classList.add('correct');
      } else if (opt === previousAnswer.chosen) {
        btn.classList.add('incorrect');
      }
    }
    
    optionsContainer.appendChild(btn);
  });
  
  // Handle Nav buttons state
  btnPrev.disabled = (currentQuestionIndex === 0);
  btnNext.textContent = (currentQuestionIndex === filteredQuestions.length - 1) ? 'Hoàn thành' : 'Câu Tiếp Theo';
  
  // Sync starting index inputs
  startIndexInput.value = currentQuestionIndex + 1;
}


// Build the Vietnamese meaning card inside explanation box
function showVietMeaning(question) {
  if (!vocabVietMeaning) return;
  // Highlight tested term vs main word
  const isMainWord = (question.testedTerm === question.vocabWord);
  const termLabel = isMainWord
    ? `<span class="viet-highlight-main">${question.vocabWord}</span>`
    : `<span class="viet-highlight-main">${question.vocabWord}</span> &rarr; <span class="viet-highlight-syn">${question.testedTerm}</span>`;
  vocabVietMeaning.innerHTML =
    `<i class="fa-solid fa-language"></i> ${termLabel}: <em>${question.vietDef}</em>`;
}

// Option selection logic
function handleOptionClick(clickedBtn, chosenOption, question) {
  // Prevent double clicking / modifying answers
  if (answeredMap[question.id]) return;
  
  const isCorrect = (chosenOption === question.answer);
  
  // Update state
  answeredMap[question.id] = {
    chosen: chosenOption,
    isCorrect: isCorrect
  };
  
  completedCount = Object.keys(answeredMap).length;
  if (isCorrect) {
    score += 1;
  }
  
  // Trigger sound effect
  playSound(isCorrect);
  
  // Update UI statistics
  updateStats();
  
  // Highlight buttons
  const buttons = optionsContainer.querySelectorAll('.option-btn');
  buttons.forEach(btn => {
    btn.disabled = true; // Disable further clicking
    const btnVal = btn.dataset.optionValue;
    if (btnVal === question.answer) {
      btn.classList.add('correct');
    } else if (btnVal === chosenOption && !isCorrect) {
      btn.classList.add('incorrect');
    }
  });

  // Sau khi trả lời → reveal từ vựng và enable nút phát âm từ
  focusWord.textContent = question.testedTerm;
  focusWord.classList.remove('word-hidden');
  focusPos.textContent = `(${question.pos})`;
  focusPos.style.visibility = 'visible';
  btnPronounceWord.disabled = false;
  btnPronounceWord.classList.remove('btn-disabled');

  // Show explanation and highlighted viet meaning
  explanationBox.classList.add('active');
  explanationText.textContent = question.explanation;

  if (vocabVietMeaning && question.vietDef) {
    showVietMeaning(question);
  }
  
  // Persist state
  saveProgress();
}

// Update Score and Progress UI
function updateStats() {
  scoreDisplay.textContent = score;
  completedDisplay.textContent = completedCount;
  
  // Calculate percentage based on total database questions
  const total = quizQuestions.length;
  const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  
  progressPercent.textContent = `${percent}%`;
  progressFill.style.width = `${percent}%`;
}

// Navigation Controls
function prevQuestion() {
  if (currentQuestionIndex > 0) {
    currentQuestionIndex--;
    loadQuestion();
  }
}

function nextQuestion() {
  if (currentQuestionIndex < filteredQuestions.length - 1) {
    currentQuestionIndex++;
    loadQuestion();
  } else {
    // End of quiz reached
    alert(`Chúc mừng! Bạn đã hoàn thành loạt câu hỏi trắc nghiệm.\nTổng số câu đã làm: ${completedCount}\nSố câu đúng: ${score} / ${completedCount}`);
  }
}

function jumpToQuestion() {
  const rawIdx = parseInt(startIndexInput.value);
  if (!isNaN(rawIdx) && rawIdx >= 1 && rawIdx <= filteredQuestions.length) {
    currentQuestionIndex = rawIdx - 1;
    loadQuestion();
  } else {
    alert(`Số câu hỏi hợp lệ là từ 1 đến ${filteredQuestions.length}`);
  }
}

// Pronounce speaker click — handled by individual buttons
// (handlePronounceWordClick and handlePronounceSentenceClick defined above)

// Tabs switching logic
function switchTab(tab) {
  activeTab = tab;
  if (tab === 'quiz') {
    tabQuiz.classList.add('active');
    tabLibrary.classList.remove('active');
    quizSection.classList.add('active');
    librarySection.classList.remove('active');
  } else {
    tabLibrary.classList.add('active');
    tabQuiz.classList.remove('active');
    librarySection.classList.add('active');
    quizSection.classList.remove('active');
    renderLibrary();
  }
}

// --- LIBRARY SECTION RENDERING ---
function renderLibrary() {
  libraryTopicsList.innerHTML = '';
  
  const searchText = librarySearch.value.trim().toLowerCase();
  const selectedTopic = libraryTopicSelect.value;
  
  vocabularyData.forEach(topic => {
    // Filter by topic first
    if (selectedTopic !== 'all' && topic.id !== parseInt(selectedTopic)) {
      return;
    }
    
    // Filter words in this topic based on search input
    const matchedWords = topic.words.filter(w => {
      const matchWord = w.word.toLowerCase().includes(searchText);
      const matchViet = w.vietDef.toLowerCase().includes(searchText);
      const matchSyn = w.engDefs.some(syn => syn.toLowerCase().includes(searchText));
      return matchWord || matchViet || matchSyn;
    });
    
    // If we're searching and this topic contains no matching words, hide it
    if (searchText && matchedWords.length === 0) {
      return;
    }
    
    // Render Topic Accordion Card
    const accordionItem = document.createElement('div');
    accordionItem.className = 'accordion-item';
    if (searchText) accordionItem.classList.add('open'); // Auto open when searching
    
    const header = document.createElement('div');
    header.className = 'accordion-header';
    header.innerHTML = `
      <div class="accordion-title">
        <span class="topic-num-badge">${topic.id}</span>
        <h4>${topic.name}</h4>
      </div>
      <i class="fa-solid fa-chevron-down accordion-chevron"></i>
    `;
    
    // Toggle accordion logic
    header.addEventListener('click', () => {
      accordionItem.classList.toggle('open');
    });
    
    const content = document.createElement('div');
    content.className = 'accordion-content';
    
    const tableWrapper = document.createElement('div');
    tableWrapper.className = 'vocab-table-wrapper';
    
    // Build vocabulary table for matched words
    const table = document.createElement('table');
    table.className = 'vocab-table';
    table.innerHTML = `
      <thead>
        <tr>
          <th>Từ vựng</th>
          <th>Từ loại</th>
          <th>Từ đồng nghĩa / Định nghĩa Anh</th>
          <th>Nghĩa tiếng Việt</th>
          <th>Thao tác</th>
        </tr>
      </thead>
      <tbody>
      </tbody>
    `;
    
    const tbody = table.querySelector('tbody');
    const displayWords = searchText ? matchedWords : topic.words;
    
    displayWords.forEach(w => {
      const tr = document.createElement('tr');
      const synonymsStr = w.engDefs.join(', ') || '-';
      
      tr.innerHTML = `
        <td class="col-word">${w.word}</td>
        <td class="col-pos">${w.pos}</td>
        <td class="col-eng">${synonymsStr}</td>
        <td class="col-viet">${w.vietDef}</td>
        <td class="col-action">
          <button class="btn-table-action btn-audio-table" title="Nghe phát âm từ vựng">
            <i class="fa-solid fa-volume-high"></i>
          </button>
          <button class="btn-table-test" title="Làm câu hỏi của từ này">Luyện tập</button>
        </td>
      `;
      
      // Speaker icon click inside table
      const btnSpeak = tr.querySelector('.btn-audio-table');
      btnSpeak.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof speechSynthesis !== 'undefined') {
          const utterance = new SpeechSynthesisUtterance(w.word);
          // Apply chosen voice
          const selectedVoiceName = voiceSelect.value;
          if (selectedVoiceName) {
            const selectedVoice = voices.find(v => v.name === selectedVoiceName);
            if (selectedVoice) utterance.voice = selectedVoice;
          }
          speechSynthesis.speak(utterance);
        }
      });
      
      // Jump to quiz button click inside table
      const btnTest = tr.querySelector('.btn-table-test');
      btnTest.addEventListener('click', (e) => {
        e.stopPropagation();
        
        // Find question corresponding to this vocabulary word
        const qIdx = quizQuestions.findIndex(q => q.vocabId === w.id && q.testedTerm === w.word);
        if (qIdx !== -1) {
          // Reset filters to 'all' to ensure we can reach it
          topicFilter.value = 'all';
          applyQuizFilter();
          
          currentQuestionIndex = qIdx;
          switchTab('quiz');
          loadQuestion();
        } else {
          alert('Không tìm thấy câu hỏi tương ứng cho từ vựng này.');
        }
      });
      
      tbody.appendChild(tr);
    });
    
    tableWrapper.appendChild(table);
    content.appendChild(tableWrapper);
    accordionItem.appendChild(header);
    accordionItem.appendChild(content);
    libraryTopicsList.appendChild(accordionItem);
  });
}

// Local Storage Progress Persistence
function saveProgress() {
  const progressState = {
    score: score,
    completedCount: completedCount,
    answeredMap: answeredMap
  };
  localStorage.setItem('toeic_vocab_pro_state', JSON.stringify(progressState));
}

function loadProgress() {
  const saved = localStorage.getItem('toeic_vocab_pro_state');
  if (saved) {
    try {
      const state = JSON.parse(saved);
      score = state.score || 0;
      completedCount = state.completedCount || 0;
      answeredMap = state.answeredMap || {};
      
      updateStats();
    } catch (e) {
      console.log("Error loading saved state", e);
    }
  }
}

// ── Theme Management ──────────────────────────────────────────────────────────
function applyTheme(theme) {
  currentTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('toeic_vocab_theme', theme);

  // Swap icon: moon for dark mode, sun for light mode
  const icon = themeToggleBtn.querySelector('i');
  if (theme === 'light') {
    icon.className = 'fa-solid fa-sun';
    themeToggleBtn.title = 'Chuyển sang giao diện Tối';
  } else {
    icon.className = 'fa-solid fa-moon';
    themeToggleBtn.title = 'Chuyển sang giao diện Sáng';
  }
}

function initTheme() {
  const saved = localStorage.getItem('toeic_vocab_theme');
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

// Event Listeners Registration
function registerEventListeners() {
  btnPrev.addEventListener('click', prevQuestion);
  btnNext.addEventListener('click', nextQuestion);
  btnJump.addEventListener('click', jumpToQuestion);
  btnPronounceWord.addEventListener('click', handlePronounceWordClick);
  btnPronounceSentence.addEventListener('click', handlePronounceSentenceClick);
  topicFilter.addEventListener('change', applyQuizFilter);

  // Theme toggle
  themeToggleBtn.addEventListener('click', () => {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });

  // Tab triggers
  tabQuiz.addEventListener('click', () => switchTab('quiz'));
  tabLibrary.addEventListener('click', () => switchTab('library'));

  // Library filters
  librarySearch.addEventListener('input', renderLibrary);
  libraryTopicSelect.addEventListener('change', renderLibrary);

  // Allow press 'Enter' on jump input
  startIndexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      jumpToQuestion();
    }
  });
}

// App Initialization
function initApp() {
  initTheme();
  loadProgress();
  initTopicFilters();

  // Set default filtered set to all questions
  filteredQuestions = [...quizQuestions];
  totalQuestionsLbl.textContent = filteredQuestions.length;
  startIndexInput.max = filteredQuestions.length;

  registerEventListeners();
  loadQuestion();
}

// Start everything when DOM is ready
document.addEventListener('DOMContentLoaded', initApp);
