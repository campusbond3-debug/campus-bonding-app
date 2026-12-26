import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  ActivityIndicator, Alert, Platform, ScrollView, RefreshControl 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function QuizScreen({ navigation }) {
  const { theme, darkMode } = useSettings();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [myAttempt, setMyAttempt] = useState(null);
  const [attemptCount, setAttemptCount] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [lastWinner, setLastWinner] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useFocusEffect(useCallback(() => { fetchQuiz(); checkAdmin(); }, []));

  async function checkAdmin() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('is_admin, is_super_admin')
      .eq('id', user.id)
      .maybeSingle();
    setIsAdmin(!!(data?.is_admin || data?.is_super_admin));
  }

  async function fetchQuiz() {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('get_or_create_current_quiz');
      if (error) throw error;
      setQuiz(data?.quiz || null);
      setMyAttempt(data?.my_attempt || null);
      setAttemptCount(data?.my_attempt_count || 0);
      setBestScore(data?.my_best_score || 0);
      setLastWinner(data?.last_winner || null);
    } catch (e) {
      Alert.alert('Quiz Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function onRefresh() {
    setRefreshing(true);
    fetchQuiz();
  }

  function startQuiz() {
    if (!quiz) return;
    if (!quiz.question_count || quiz.question_count === 0) {
      Alert.alert('Coming Soon', 'No questions have been added for this week yet. Please check back soon.');
      return;
    }
    navigation.navigate('QuizPlay', { quizId: quiz.id, quizTitle: quiz.title });
  }

  if (loading && !quiz) {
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
        <Text style={[styles.headerTitle, { color: theme.text }]}>🧠 Weekly Quiz</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 15, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {quiz && (
          <View style={[styles.quizCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.quizTitle, { color: theme.text }]}>{quiz.title}</Text>
            <Text style={[styles.weekRange, { color: theme.subText }]}>
              📅 {quiz.week_start} → {quiz.week_end}
            </Text>
            <Text style={[styles.qCount, { color: theme.subText }]}>
              ❓ Question Pool: {quiz.question_count} question{quiz.question_count === 1 ? '' : 's'}
            </Text>

            {attemptCount > 0 && (
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{bestScore}</Text>
                  <Text style={styles.statLabel}>Best Score</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{attemptCount}</Text>
                  <Text style={styles.statLabel}>Attempts</Text>
                </View>
              </View>
            )}

            <TouchableOpacity style={styles.startBtn} onPress={startQuiz}>
              <Text style={styles.startBtnText}>
                {attemptCount > 0 ? '🔄 Play Again (New Questions)' : '🚀 Start Quiz'}
              </Text>
            </TouchableOpacity>

            {attemptCount > 0 && myAttempt && (
              <TouchableOpacity
                style={styles.viewResultsBtn}
                onPress={() => navigation.navigate('QuizResults', {
                  quizId: quiz.id,
                  quizTitle: quiz.title,
                  result: {
                    score: myAttempt.score,
                    total: myAttempt.total,
                    results: myAttempt.answers || [],
                    points_awarded: 0,
                  },
                })}
              >
                <Text style={styles.viewResultsText}>📝 View Last Answers</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {lastWinner && (
          <View style={styles.winnerCard}>
            <Text style={styles.winnerTitle}>🏆 Last Week's Winner</Text>
            <Text style={styles.winnerName}>
              {lastWinner.full_name || lastWinner.username}
            </Text>
            <Text style={styles.winnerScore}>
              Score: {lastWinner.score} correct
            </Text>
            <Text style={styles.winnerWeek}>
              {lastWinner.week_start} → {lastWinner.week_end}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.winnersBtn}
          onPress={() => navigation.navigate('QuizWinners')}
        >
          <Text style={styles.winnersBtnText}>🏆 All Weekly Winners →</Text>
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity
            style={styles.adminBtn}
            onPress={() => navigation.navigate('ManageQuiz')}
          >
            <Text style={styles.adminBtnText}>⚙️ Manage Quiz Questions</Text>
          </TouchableOpacity>
        )}

        <View style={[styles.infoBox, { backgroundColor: darkMode ? '#1e293b' : '#eff6ff' }]}>
          <Text style={[styles.infoText, { color: theme.subText }]}>
            🔄 প্রতিবার নতুন র‍্যান্ডম প্রশ্ন আসবে{'\n'}
            🎁 প্রথম অ্যাটেম্পটে অংশগ্রহণ: +5 points{'\n'}
            🏆 Weekly Winner: +20 points{'\n'}
            ⏱️ Tie-breaker: whoever finished earlier wins
          </Text>
        </View>
      </ScrollView>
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

  quizCard: { padding: 18, borderRadius: 16, borderWidth: 1, marginBottom: 15 },
  quizTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 6 },
  weekRange: { fontSize: 13, marginBottom: 4 },
  qCount: { fontSize: 13, marginBottom: 12 },

  statsRow: { flexDirection: 'row', marginBottom: 15 },
  statBox: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 12, padding: 10, alignItems: 'center', marginRight: 8 },
  statNumber: { fontSize: 20, fontWeight: 'bold', color: '#8b5cf6' },
  statLabel: { fontSize: 11, color: '#64748b', marginTop: 2 },

  startBtn: { backgroundColor: '#8b5cf6', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  startBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  viewResultsBtn: { marginTop: 10, paddingVertical: 10, alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 10 },
  viewResultsText: { color: '#475569', fontWeight: 'bold', fontSize: 14 },

  winnerCard: { backgroundColor: '#fef9c3', padding: 15, borderRadius: 14, borderWidth: 1, borderColor: '#fde047', marginBottom: 15 },
  winnerTitle: { fontSize: 14, fontWeight: 'bold', color: '#854d0e', marginBottom: 4 },
  winnerName: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  winnerScore: { fontSize: 13, color: '#713f12', marginTop: 2 },
  winnerWeek: { fontSize: 11, color: '#92400e', marginTop: 2 },

  winnersBtn: { backgroundColor: '#f3e8ff', padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: '#d8b4fe' },
  winnersBtnText: { color: '#6d28d9', fontWeight: 'bold', fontSize: 15 },

  adminBtn: { backgroundColor: '#e0f2fe', padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: '#7dd3fc' },
  adminBtnText: { color: '#0369a1', fontWeight: 'bold', fontSize: 15 },

  infoBox: { padding: 14, borderRadius: 12, marginTop: 10 },
  infoText: { fontSize: 12, lineHeight: 20 },
});