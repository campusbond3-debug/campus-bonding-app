import React from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  ScrollView, Platform 
} from 'react-native';
import { useSettings } from '../lib/SettingsContext';

export default function QuizResultsScreen({ route, navigation }) {
  const { quizTitle, result, quizId } = route.params;
  const { theme } = useSettings();

  const results = result?.results || [];
  const score = result?.score || 0;
  const total = result?.total || results.length;
  const points = result?.points_awarded || 0;
  const isFirstAttempt = result?.is_first_attempt;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Quiz Results</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 50 }}>
        <View style={styles.scoreCard}>
          <Text style={styles.scoreEmoji}>{score === total && total > 0 ? '🎉' : score >= total / 2 ? '👏' : '💪'}</Text>
          <Text style={styles.scoreText}>{score} / {total}</Text>
          <Text style={styles.scoreSub}>{quizTitle}</Text>
          {points > 0 && (
            <View style={styles.pointsBadge}>
              <Text style={styles.pointsBadgeText}>+{points} Points Earned</Text>
            </View>
          )}
          {!isFirstAttempt && (
            <Text style={styles.practiceNote}>Practice attempt — no extra points</Text>
          )}
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.playAgainBtn}
            onPress={() => {
              if (quizId) {
                navigation.replace('QuizPlay', { quizId, quizTitle });
              } else {
                navigation.navigate('Quiz');
              }
            }}
          >
            <Text style={styles.playAgainText}>🔄 Play Again (New Questions)</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.backQuizBtn}
          onPress={() => navigation.navigate('Quiz')}
        >
          <Text style={styles.backQuizText}>🏠 Back to Quiz Home</Text>
        </TouchableOpacity>

        {results.map((r, idx) => (
          <View key={r.question_id || idx} style={[styles.reviewCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.reviewHeader}>
              <Text style={[styles.reviewNum, { color: theme.subText }]}>Q{idx + 1}</Text>
              <Text style={r.is_correct ? styles.correctTag : styles.wrongTag}>
                {r.is_correct ? '✅ Correct' : '❌ Wrong'}
              </Text>
            </View>
            <Text style={[styles.reviewQuestion, { color: theme.text }]}>{r.question_text}</Text>

            <View style={styles.optionsReview}>
              {r.options.map((opt, i) => {
                const isCorrect = i === r.correct_index;
                const isSelected = i === r.selected_index;
                return (
                  <View
                    key={i}
                    style={[
                      styles.reviewOption,
                      isCorrect && styles.reviewOptionCorrect,
                      isSelected && !isCorrect && styles.reviewOptionWrong,
                    ]}
                  >
                    <Text style={styles.reviewOptionText}>
                      {String.fromCharCode(65 + i)}. {opt}
                      {isCorrect ? '  ✓' : ''}
                      {isSelected && !isCorrect ? '  ← Your answer' : ''}
                      {isCorrect && isSelected ? '  ← You selected' : ''}
                    </Text>
                  </View>
                );
              })}
            </View>

            {r.explanation ? (
              <View style={styles.explanationBox}>
                <Text style={styles.explanationText}>💡 {r.explanation}</Text>
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },

  scoreCard: { backgroundColor: '#ede9fe', padding: 25, borderRadius: 16, alignItems: 'center', marginBottom: 15 },
  scoreEmoji: { fontSize: 48, marginBottom: 8 },
  scoreText: { fontSize: 34, fontWeight: 'bold', color: '#5b21b6' },
  scoreSub: { fontSize: 13, color: '#6d28d9', marginTop: 4 },
  pointsBadge: { backgroundColor: '#fef3c7', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, marginTop: 12 },
  pointsBadgeText: { fontSize: 13, fontWeight: 'bold', color: '#92400e' },
  practiceNote: { fontSize: 12, color: '#6d28d9', marginTop: 10, fontStyle: 'italic' },

  actionRow: { flexDirection: 'row', marginBottom: 10 },
  playAgainBtn: { flex: 1, backgroundColor: '#8b5cf6', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  playAgainText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  backQuizBtn: { backgroundColor: '#f1f5f9', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginBottom: 20 },
  backQuizText: { color: '#475569', fontWeight: 'bold', fontSize: 14 },

  reviewCard: { padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 14 },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  reviewNum: { fontSize: 13, fontWeight: 'bold' },
  correctTag: { fontSize: 12, fontWeight: 'bold', color: '#059669' },
  wrongTag: { fontSize: 12, fontWeight: 'bold', color: '#dc2626' },
  reviewQuestion: { fontSize: 15, fontWeight: 'bold', marginBottom: 10, lineHeight: 22 },

  optionsReview: { marginBottom: 10 },
  reviewOption: { padding: 10, borderRadius: 8, backgroundColor: '#f1f5f9', marginBottom: 6 },
  reviewOptionCorrect: { backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac' },
  reviewOptionWrong: { backgroundColor: '#fee2e2', borderWidth: 1, borderColor: '#fecaca' },
  reviewOptionText: { fontSize: 13, color: '#1e293b' },

  explanationBox: { backgroundColor: '#fef9c3', padding: 10, borderRadius: 8 },
  explanationText: { fontSize: 12, color: '#713f12', lineHeight: 18 },
});