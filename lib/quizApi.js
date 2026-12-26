// lib/quizApi.js
import { supabase } from './supabase';

const BASE_URL = 'https://opentdb.com/api.php';

const CATEGORIES = [
  { id: 9, name: 'General Knowledge' },
  { id: 10, name: 'Books' },
  { id: 11, name: 'Film' },
  { id: 12, name: 'Music' },
  { id: 14, name: 'Television' },
  { id: 15, name: 'Video Games' },
  { id: 17, name: 'Science & Nature' },
  { id: 18, name: 'Computers' },
  { id: 19, name: 'Mathematics' },
  { id: 20, name: 'Mythology' },
  { id: 21, name: 'Sports' },
  { id: 22, name: 'Geography' },
  { id: 23, name: 'History' },
  { id: 24, name: 'Politics' },
  { id: 25, name: 'Art' },
  { id: 27, name: 'Animals' },
  { id: 28, name: 'Vehicles' },
  { id: 29, name: 'Comics' },
  { id: 30, name: 'Gadgets' },
  { id: 31, name: 'Anime & Manga' },
  { id: 32, name: 'Cartoons' },
];

const DIFFICULTIES = ['easy', 'medium', 'hard'];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function decodeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&eacute;/g, 'é')
    .replace(/&hellip;/g, '…')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&nbsp;/g, ' ');
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h) + s.charCodeAt(i);
    h |= 0;
  }
  return 'q_' + Math.abs(h).toString(36);
}

// OpenTDB rate limit: response_code 5 হলে অপেক্ষা করে retry
async function fetchBatch(categoryId, difficulty) {
  const url = `${BASE_URL}?amount=50&category=${categoryId}&difficulty=${difficulty}&type=multiple`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    let data = await res.json();

    if (data.response_code === 5) {
      await sleep(6000);
      const retry = await fetch(url);
      data = await retry.json();
    }

    if (data.response_code !== 0) return [];
    return data.results || [];
  } catch (e) {
    console.log('fetchBatch error:', e.message);
    return [];
  }
}

export async function fetchExternalQuestions(amount = 10, difficulty = 'medium', category = null) {
  let url = `${BASE_URL}?amount=${amount}&type=multiple&difficulty=${difficulty}`;
  if (category) url += `&category=${category}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  const data = await res.json();
  if (data.response_code !== 0 || !data.results || data.results.length === 0) {
    throw new Error('No questions returned');
  }

  return data.results.map((item) => {
    const question = decodeHtml(item.question);
    const correctAnswer = decodeHtml(item.correct_answer);
    const incorrect = item.incorrect_answers.map((a) => decodeHtml(a));
    const allOptions = shuffleArray([correctAnswer, ...incorrect]);
    const correctIndex = allOptions.indexOf(correctAnswer);
    return {
      question_text: question,
      options: allOptions,
      correct_index: correctIndex,
      explanation: `Correct answer: ${correctAnswer}`,
      category: decodeHtml(item.category) || 'General Knowledge',
    };
  });
}

// ২০০০+ প্রশ্নের ব্যাংক সিড (রেট লিমিট মেনে ৬ সেকেন্ড বিরতি)
export async function seedQuestionBank({ onProgress } = {}) {
  let inserted = 0;
  let skipped = 0;
  let total = 0;

  for (let i = 0; i < CATEGORIES.length; i++) {
    const cat = CATEGORIES[i];

    for (let j = 0; j < DIFFICULTIES.length; j++) {
      const diff = DIFFICULTIES[j];

      onProgress?.({
        category: cat.name,
        difficulty: diff,
        inserted,
        step: i * DIFFICULTIES.length + j + 1,
        totalSteps: CATEGORIES.length * DIFFICULTIES.length,
      });

      const items = await fetchBatch(cat.id, diff);
      if (items.length === 0) {
        await sleep(6000);
        continue;
      }

      const rows = items.map((item) => {
        const question = decodeHtml(item.question).trim();
        const correctAnswer = decodeHtml(item.correct_answer);
        const incorrect = item.incorrect_answers.map((a) => decodeHtml(a));
        const allOptions = shuffleArray([correctAnswer, ...incorrect]);
        const correctIndex = allOptions.indexOf(correctAnswer);

        return {
          question_hash: hashString(question.toLowerCase()),
          question_text: question,
          options: allOptions,
          correct_index: correctIndex,
          explanation: `Correct answer: ${correctAnswer}`,
          category: cat.name,
          difficulty: diff,
          source: 'opentdb',
        };
      });

      total += rows.length;

      // প্রতিটি রো আলাদাভাবে ইনসার্ট; ডুপ্লিকেট হলে স্কিপ
      for (const row of rows) {
        const { error } = await supabase.from('question_bank').insert(row);
        if (error) {
          if (error.code === '23505') {
            skipped++;
          } else {
            console.log('Insert error:', error.message);
            skipped++;
          }
        } else {
          inserted++;
        }
      }

      // OpenTDB রেট লিমিট: প্রতি রিকোয়েস্টে ৬ সেকেন্ড বিরতি
      await sleep(6000);
    }
  }

  return { inserted, skipped, total };
}

export async function countQuestionBank() {
  const { count, error } = await supabase
    .from('question_bank')
    .select('id', { count: 'exact', head: true });
  if (error) return 0;
  return count || 0;
}