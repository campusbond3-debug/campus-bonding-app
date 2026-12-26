import React, { useState, useCallback } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  ActivityIndicator, Platform, Image 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function QuizWinnersScreen({ navigation }) {
  const { theme } = useSettings();
  const [winners, setWinners] = useState([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => { fetchWinners(); }, []));

  async function fetchWinners() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('quiz_winners')
        .select(`
          id, score, rank, awarded_at,
          user:user_id (full_name, username, avatar_url, university:university_id (short_name, name)),
          quiz:quiz_id (title, week_start, week_end)
        `)
        .order('awarded_at', { ascending: false });
      if (error) throw error;
      setWinners(data || []);
    } catch (e) {
      console.log('Winners error:', e.message);
    } finally {
      setLoading(false);
    }
  }

  const renderWinner = ({ item }) => {
    const u = item.user || {};
    const q = item.quiz || {};
    const name = u.full_name || u.username || 'User';
    const firstLetter = name.charAt(0).toUpperCase();
    const uni = u.university?.short_name || u.university?.name || '';

    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {u.avatar_url ? (
          <Image source={{ uri: u.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{firstLetter}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]}>🏆 {name}</Text>
          {uni ? <Text style={[styles.meta, { color: theme.subText }]}>🏛️ {uni}</Text> : null}
          <Text style={[styles.quizTitle, { color: theme.subText }]} numberOfLines={1}>{q.title}</Text>
        </View>
        <View style={styles.scoreBox}>
          <Text style={styles.scoreNumber}>{item.score}</Text>
          <Text style={styles.scoreLabel}>correct</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>🏆 Quiz Winners</Text>
        <View style={{ width: 50 }} />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={winners}
          keyExtractor={(item) => item.id}
          renderItem={renderWinner}
          contentContainerStyle={{ padding: 15 }}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: theme.subText }]}>
              No winners yet. Complete this week's quiz to be the first!
            </Text>
          }
        />
      )}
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
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14,
    borderWidth: 1, marginBottom: 10,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12, backgroundColor: '#e2e8f0' },
  avatarPlaceholder: {
    width: 44, height: 44, borderRadius: 22, marginRight: 12,
    backgroundColor: '#f59e0b', justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  name: { fontSize: 15, fontWeight: 'bold' },
  meta: { fontSize: 11, marginTop: 2 },
  quizTitle: { fontSize: 11, marginTop: 2 },
  scoreBox: { alignItems: 'center', marginLeft: 8 },
  scoreNumber: { fontSize: 17, fontWeight: 'bold', color: '#f59e0b' },
  scoreLabel: { fontSize: 10, color: '#64748b' },
  empty: { textAlign: 'center', marginTop: 40 },
});