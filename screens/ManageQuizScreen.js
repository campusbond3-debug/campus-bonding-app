import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  TextInput, Alert, ActivityIndicator, Platform, ScrollView, 
  KeyboardAvoidingView, Modal 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';
import { seedQuestionBank } from '../lib/quizApi';

const CATEGORIES = ['General Knowledge', 'Current Affairs', 'Science', 'History', 'Literature', 'Sports', 'Bangladesh'];

export default function ManageQuizScreen({ navigation }) {
  const { theme } = useSettings();
  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [bankCount, setBankCount] = useState(0);

  const [questionText, setQuestionText] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [category, setCategory] = useState('General Knowledge');
  const [submitting, setSubmitting] = useState(false);
  const [catModal, setCatModal] = useState(false);

  const [seeding, setSeeding] = useState(false);
  const [seedProgress, setSeedProgress] = useState(null);

  useFocusEffect(useCallback(() => { loadAll(); }, []));

  async function loadAll() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);

      const { data: quizData, error: qErr } = await supabase.rpc('get_or_create_current_quiz');
      if (qErr) throw qErr;
      const quizInfo = quizData?.quiz;
      setQuiz(quizInfo);

      // ব্যাংকের সঠিক সংখ্যা সরাসরি RPC থেকে আনা
      const { data: bankCnt, error: bankErr } = await supabase.rpc('get_question_bank_count');
      if (!bankErr) setBankCount(bankCnt || 0);

      if (quizInfo?.id) {
        const { data: qs, error } = await supabase
          .from('quiz_questions')
          .select('*')
          .eq('quiz_id', quizInfo.id)
          .order('created_at', { ascending: true });
        if (error) throw error;
        setQuestions(qs || []);
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function startAutoSeed() {
    Alert.alert(
      'Auto-Seed 2000+ Questions?',
      'This will fetch ~2000+ unique questions from OpenTDB across 21 categories. It will take about 6-7 minutes. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start',
          onPress: async () => {
            setSeeding(true);
            setSeedProgress({ step: 0, totalSteps: 63, category: '...', difficulty: '...', inserted: 0 });
            try {
              const result = await seedQuestionBank({
                onProgress: (info) => setSeedProgress(info),
              });
              Alert.alert(
                'Seeding Complete ✅',
                `Inserted: ${result.inserted}\nSkipped (duplicates): ${result.skipped}\nTotal fetched: ${result.total}`,
                [{ text: 'OK', onPress: () => loadAll() }]
              );
            } catch (e) {
              Alert.alert('Seed Failed', e.message);
            } finally {
              setSeeding(false);
              setSeedProgress(null);
            }
          },
        },
      ]
    );
  }

  function setOption(idx, val) {
    const next = [...options];
    next[idx] = val;
    setOptions(next);
  }

  async function addQuestion() {
    if (!quiz?.id) return;
    if (!questionText.trim()) return Alert.alert('Required', 'Question text is required.');
    if (options.some((o) => !o.trim())) return Alert.alert('Required', 'All four options are required.');

    setSubmitting(true);
    try {
      const { error } = await supabase.from('quiz_questions').insert([{
        quiz_id: quiz.id,
        question_text: questionText.trim(),
        options: options.map((o) => o.trim()),
        correct_index: correctIndex,
        explanation: explanation.trim() || null,
        category,
        created_by: currentUserId,
      }]);
      if (error) throw error;

      Alert.alert('Added ✅', 'Question added successfully.');
      setQuestionText('');
      setOptions(['', '', '', '']);
      setCorrectIndex(0);
      setExplanation('');
      loadAll();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteQuestion(id) {
    Alert.alert('Delete Question', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const { error } = await supabase.from('quiz_questions').delete().eq('id', id);
        if (error) Alert.alert('Error', error.message);
        else loadAll();
      }}
    ]);
  }

  if (loading) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>⚙️ Manage Quiz</Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>🧠 {quiz?.title}</Text>
            <Text style={styles.infoSub}>📅 {quiz?.week_start} → {quiz?.week_end}</Text>
            <Text style={styles.infoSub}>❓ Current Questions: {questions.length}</Text>
            <Text style={styles.infoSub}>🏦 Question Bank: {bankCount} questions</Text>
          </View>

          {/* Auto-Seed Section */}
          <View style={styles.seedCard}>
            <Text style={styles.seedTitle}>🌐 Auto-Seed from OpenTDB</Text>
            <Text style={styles.seedSub}>
              Fetch ~2000+ unique questions across 21 categories. Run once; new weekly quizzes auto-populate from this bank.
            </Text>

            {seeding && seedProgress && (
              <View style={styles.progressBox}>
                <Text style={styles.progressLabel}>
                  Step {seedProgress.step} / {seedProgress.totalSteps}
                </Text>
                <Text style={styles.progressDetail}>
                  📚 {seedProgress.category} • 🎯 {seedProgress.difficulty}
                </Text>
                <Text style={styles.progressDetail}>
                  ✅ Inserted: {seedProgress.inserted}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.seedBtn, seeding && { opacity: 0.6 }]}
              onPress={startAutoSeed}
              disabled={seeding}
            >
              {seeding ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.seedBtnText}>🌐 Start Auto-Seed 2000+ Questions</Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>➕ Add New Question</Text>

          <Text style={[styles.label, { color: theme.subText }]}>Question *</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
            placeholder="Type the question..."
            placeholderTextColor="#94a3b8"
            value={questionText}
            onChangeText={setQuestionText}
            multiline
          />

          {[0, 1, 2, 3].map((i) => (
            <View key={i}>
              <Text style={[styles.label, { color: theme.subText }]}>
                Option {String.fromCharCode(65 + i)} {correctIndex === i ? '(Correct ✓)' : ''}
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                placeholder={`Option ${String.fromCharCode(65 + i)}`}
                placeholderTextColor="#94a3b8"
                value={options[i]}
                onChangeText={(t) => setOption(i, t)}
              />
            </View>
          ))}

          <Text style={[styles.label, { color: theme.subText }]}>Select Correct Answer</Text>
          <View style={styles.correctRow}>
            {[0, 1, 2, 3].map((i) => (
              <TouchableOpacity
                key={i}
                style={[styles.correctBtn, correctIndex === i && styles.correctBtnActive]}
                onPress={() => setCorrectIndex(i)}
              >
                <Text style={[styles.correctBtnText, correctIndex === i && { color: '#fff' }]}>
                  {String.fromCharCode(65 + i)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.label, { color: theme.subText }]}>Category</Text>
          <TouchableOpacity
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, justifyContent: 'center' }]}
            onPress={() => setCatModal(true)}
          >
            <Text style={{ color: theme.text }}>{category}</Text>
          </TouchableOpacity>

          <Text style={[styles.label, { color: theme.subText }]}>Explanation (optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text, height: 80 }]}
            placeholder="Explain the correct answer..."
            placeholderTextColor="#94a3b8"
            value={explanation}
            onChangeText={setExplanation}
            multiline
            textAlignVertical="top"
          />

          <TouchableOpacity style={styles.submitBtn} onPress={addQuestion} disabled={submitting}>
            {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add Question</Text>}
          </TouchableOpacity>

          <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 30 }]}>
            📋 Current Quiz Questions ({questions.length})
          </Text>

          {questions.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.subText }]}>
              No questions yet. Use Auto-Seed above or add manually.
            </Text>
          ) : (
            questions.map((q, idx) => (
              <View key={q.id} style={[styles.qCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[styles.qText, { color: theme.text, flex: 1 }]}>
                    Q{idx + 1}. {q.question_text}
                  </Text>
                  <TouchableOpacity onPress={() => deleteQuestion(q.id)}>
                    <Text style={{ fontSize: 16 }}>🗑️</Text>
                  </TouchableOpacity>
                </View>
                {q.options.map((o, i) => (
                  <Text
                    key={i}
                    style={[
                      styles.qOption,
                      { color: theme.subText },
                      i === q.correct_index && { color: '#059669', fontWeight: 'bold' },
                    ]}
                  >
                    {String.fromCharCode(65 + i)}. {o}{i === q.correct_index ? '  ✓' : ''}
                  </Text>
                ))}
                <Text style={[styles.qMeta, { color: theme.subText }]}>📚 {q.category}</Text>
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={catModal} animationType="slide" transparent onRequestClose={() => setCatModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Select Category</Text>
            <ScrollView>
              {CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={styles.modalItem}
                  onPress={() => { setCategory(c); setCatModal(false); }}
                >
                  <Text style={{ color: theme.text, fontSize: 15 }}>{c}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setCatModal(false)}>
              <Text style={styles.cancelBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },

  infoCard: { backgroundColor: '#ede9fe', padding: 15, borderRadius: 14, marginBottom: 15 },
  infoTitle: { fontSize: 16, fontWeight: 'bold', color: '#5b21b6' },
  infoSub: { fontSize: 13, color: '#6d28d9', marginTop: 4 },

  seedCard: {
    backgroundColor: '#dcfce7', padding: 15, borderRadius: 14, marginBottom: 20,
    borderWidth: 1, borderColor: '#86efac',
  },
  seedTitle: { fontSize: 15, fontWeight: 'bold', color: '#166534', marginBottom: 4 },
  seedSub: { fontSize: 12, color: '#166534', lineHeight: 18, marginBottom: 10 },
  progressBox: { backgroundColor: '#fff', padding: 10, borderRadius: 10, marginBottom: 10 },
  progressLabel: { fontSize: 13, fontWeight: 'bold', color: '#166534' },
  progressDetail: { fontSize: 12, color: '#475569', marginTop: 3 },
  seedBtn: {
    backgroundColor: '#10b981', paddingVertical: 12, borderRadius: 10,
    alignItems: 'center',
  },
  seedBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  sectionTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  label: { fontSize: 13, fontWeight: 'bold', marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14,
  },

  correctRow: { flexDirection: 'row', marginBottom: 10 },
  correctBtn: {
    width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: '#cbd5e1',
    justifyContent: 'center', alignItems: 'center', marginRight: 10, backgroundColor: '#f8fafc',
  },
  correctBtnActive: { backgroundColor: '#10b981', borderColor: '#10b981' },
  correctBtnText: { fontSize: 16, fontWeight: 'bold', color: '#475569' },

  submitBtn: { backgroundColor: '#8b5cf6', padding: 15, borderRadius: 12, alignItems: 'center', marginTop: 25 },
  submitBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  qCard: { padding: 14, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
  qText: { fontSize: 14, fontWeight: 'bold', marginBottom: 6 },
  qOption: { fontSize: 13, marginBottom: 3 },
  qMeta: { fontSize: 11, marginTop: 6, fontStyle: 'italic' },
  emptyText: { textAlign: 'center', marginTop: 20 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '85%', borderRadius: 15, padding: 20, maxHeight: '70%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  modalItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  cancelBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
});