import React, { useEffect, useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  ActivityIndicator, Alert, Platform, ScrollView 
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function QuizPlayScreen({ route, navigation }) {
  const { quizId, quizTitle } = route.params;
  const { theme } = useSettings();
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedMap, setSelectedMap] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [startTime, setStartTime] = useState(null);

  useEffect(() => { loadQuestions(); }, []);

  async function loadQuestions() {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('get_quiz_questions_public', { p_quiz_id: quizId });
      if (error) throw error;
      if (!data || data.length === 0) {
        Alert.alert('No Questions', 'This quiz has no questions yet.');
        navigation.goBack();
        return;
      }
      setQuestions(data);
      setCurrentIndex(0);
      setSelectedMap({});
      setStartTime(Date.now());
    } catch (e) {
      Alert.alert('Error', e.message);
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }

  function selectOption(qid, idx) {
    setSelectedMap((prev) => ({ ...prev, [qid]: idx }));
  }

  async function doSubmit() {
    setSubmitting(true);
    try {
      const answers = questions.map((q) => ({
        question_id: q.id,
        selected_index: selectedMap[q.id] ?? -1,
      }));
      const duration = startTime ? Math.round((Date.now() - startTime) / 1000) : null;
      const { data, error } = await supabase.rpc('submit_quiz_attempt', {
        p_quiz_id: quizId,
        p_answers: answers,
        p_duration_seconds: duration,
      });
      if (error) throw error;

      navigation.replace('QuizResults', {
        quizId,
        quizTitle,
        result: data,
      });
    } catch (e) {
      Alert.alert('Submit Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  function submitQuiz() {
    const unanswered = questions.filter((q) => selectedMap[q.id] === undefined).length;
    if (unanswered > 0) {
      Alert.alert(
        'Incomplete',
        `${unanswered} question${unanswered > 1 ? 's' : ''} unanswered. Submit anyway?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Submit', onPress: doSubmit }
        ]
      );
    } else {
      doSubmit();
    }
  }

  if (loading) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  const q = questions[currentIndex];
  const selected = selectedMap[q.id];
  const isLast = currentIndex === questions.length - 1;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          onPress={() => {
            Alert.alert('Quit Quiz?', 'Your progress will be lost.', [
              { text: 'Stay', style: 'cancel' },
              { text: 'Quit', style: 'destructive', onPress: () => navigation.goBack() },
            ]);
          }}
          style={styles.backBtn}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{quizTitle}</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.progressRow}>
        <Text style={[styles.progressText, { color: theme.subText }]}>
          Question {currentIndex + 1} of {questions.length}
        </Text>
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${((currentIndex + 1) / questions.length) * 100}%` }]} />
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={[styles.questionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.categoryTag, { color: theme.subText }]}>📚 {q.category}</Text>
          <Text style={[styles.questionText, { color: theme.text }]}>{q.question_text}</Text>
        </View>

        {q.options.map((opt, idx) => {
          const isSel = selected === idx;
          return (
            <TouchableOpacity
              key={idx}
              style={[
                styles.optionBtn,
                { backgroundColor: theme.card, borderColor: theme.border },
                isSel && styles.optionBtnActive,
              ]}
              onPress={() => selectOption(q.id, idx)}
            >
              <Text style={[styles.optionLetter, isSel && { color: '#fff' }]}>
                {String.fromCharCode(65 + idx)}
              </Text>
              <Text style={[styles.optionText, { color: theme.text }, isSel && { color: '#fff' }]}>
                {opt}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
        {currentIndex > 0 && (
          <TouchableOpacity style={styles.prevBtn} onPress={() => setCurrentIndex(currentIndex - 1)}>
            <Text style={styles.prevBtnText}>← Previous</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.nextBtn}
          onPress={() => {
            if (isLast) submitQuiz();
            else setCurrentIndex(currentIndex + 1);
          }}
          disabled={submitting}
        >
          <Text style={styles.nextBtnText}>
            {submitting ? 'Submitting...' : isLast ? '✅ Submit Quiz' : 'Next →'}
          </Text>
        </TouchableOpacity>
      </View>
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
  headerTitle: { fontSize: 16, fontWeight: 'bold', flex: 1, textAlign: 'center' },

  progressRow: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 5 },
  progressText: { fontSize: 13, marginBottom: 6 },
  progressBarBg: { height: 6, backgroundColor: '#e2e8f0', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: 6, backgroundColor: '#8b5cf6' },

  questionCard: { padding: 18, borderRadius: 16, borderWidth: 1, marginBottom: 18 },
  categoryTag: { fontSize: 12, marginBottom: 8 },
  questionText: { fontSize: 18, fontWeight: 'bold', lineHeight: 26 },

  optionBtn: {
    flexDirection: 'row', alignItems: 'center',
    padding: 15, borderRadius: 12, borderWidth: 1, marginBottom: 10,
  },
  optionBtnActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  optionLetter: { fontSize: 16, fontWeight: 'bold', color: '#8b5cf6', marginRight: 12, width: 20 },
  optionText: { fontSize: 15, flex: 1 },

  footer: {
    flexDirection: 'row', justifyContent: 'space-between',
    padding: 15, borderTopWidth: 1,
  },
  prevBtn: { paddingVertical: 12, paddingHorizontal: 16 },
  prevBtnText: { fontSize: 14, color: '#64748b', fontWeight: 'bold' },
  nextBtn: { flex: 1, backgroundColor: '#8b5cf6', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginLeft: 10 },
  nextBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});