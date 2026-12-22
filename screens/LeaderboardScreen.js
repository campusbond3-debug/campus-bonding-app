import React, { useState } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  ActivityIndicator, Platform, Image
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { getLevelInfo, getUserBadges } from '../lib/gamification';
import { useSettings } from '../lib/SettingsContext';

export default function LeaderboardScreen({ navigation }) {
  const { theme } = useSettings();
  const [leaders, setLeaders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState('university'); // 'university' | 'global'
  const [myUniId, setMyUniId] = useState(null);

  useFocusEffect(
    React.useCallback(() => {
      fetchLeaders();
    }, [scope])
  );

  async function fetchLeaders() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: me } = await supabase
        .from('profiles')
        .select('university_id, is_super_admin, is_admin, moderator_university_id')
        .eq('id', user.id)
        .single();

      const uniId = me?.moderator_university_id || me?.university_id;
      setMyUniId(uniId);

      let query = supabase
        .from('profiles')
        .select(`
          id, full_name, username, avatar_url, points, role, account_type,
          academic_badge, admission_year, degree_duration_years, semester_duration_months,
          is_admin, is_super_admin, university_id,
          university:university_id (name, short_name)
        `)
        .eq('is_approved', true)
        .eq('is_suspended', false)
        .order('points', { ascending: false })
        .limit(50);

      if (scope === 'university' && uniId) {
        query = query.eq('university_id', uniId);
      }

      const { data, error } = await query;
      if (error) throw error;
      setLeaders(data || []);
    } catch (e) {
      console.log('Leaderboard error:', e.message);
    } finally {
      setLoading(false);
    }
  }

  const renderItem = ({ item, index }) => {
    const level = getLevelInfo(item.points);
    const badges = getUserBadges(item);
    const displayName = item.full_name || item.username || 'User';
    const firstLetter = displayName.charAt(0).toUpperCase();
    const uniShort = item.university?.short_name || item.university?.name || '';

    const rankIcon = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;

    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={styles.rank}>{rankIcon}</Text>
        {item.avatar_url ? (
          <Image source={{ uri: item.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{firstLetter}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{displayName}</Text>
          {uniShort ? <Text style={[styles.meta, { color: theme.subText }]}>🏛️ {uniShort}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
            {badges.slice(0, 2).map(b => (
              <View key={b.key} style={[styles.badge, { backgroundColor: b.bg }]}>
                <Text style={[styles.badgeText, { color: b.color }]}>{b.label}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={styles.pointsBox}>
          <Text style={styles.pointsNumber}>{item.points || 0}</Text>
          <Text style={styles.pointsLabel}>pts</Text>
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
        <Text style={[styles.headerTitle, { color: theme.text }]}>🏆 Leaderboard</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={[styles.tabRow, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, scope === 'university' && styles.tabBtnActive]}
          onPress={() => setScope('university')}
        >
          <Text style={[styles.tabText, scope === 'university' && styles.tabTextActive]}>🏛️ My University</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, scope === 'global' && styles.tabBtnActive]}
          onPress={() => setScope('global')}
        >
          <Text style={[styles.tabText, scope === 'global' && styles.tabTextActive]}>🌍 Global</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={leaders}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 15 }}
          ListEmptyComponent={<Text style={styles.emptyText}>No contributors yet.</Text>}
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
  tabRow: { flexDirection: 'row', padding: 10, borderBottomWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10, marginHorizontal: 4, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14,
    borderWidth: 1, marginBottom: 10,
  },
  rank: { fontSize: 18, fontWeight: 'bold', width: 36, color: '#8b5cf6' },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12, backgroundColor: '#e2e8f0' },
  avatarPlaceholder: {
    width: 44, height: 44, borderRadius: 22, marginRight: 12,
    backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  name: { fontSize: 15, fontWeight: 'bold', textTransform: 'capitalize' },
  meta: { fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, marginRight: 5, marginBottom: 2 },
  badgeText: { fontSize: 9, fontWeight: 'bold' },
  pointsBox: { alignItems: 'center', marginLeft: 8 },
  pointsNumber: { fontSize: 17, fontWeight: 'bold', color: '#8b5cf6' },
  pointsLabel: { fontSize: 10, color: '#64748b' },
  emptyText: { textAlign: 'center', marginTop: 40, color: '#64748b' },
});