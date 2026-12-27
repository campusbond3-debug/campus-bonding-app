import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  ActivityIndicator, Alert, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';

const USER_FIELDS = `id, full_name, username, avatar_url, role, account_type, academic_badge, is_admin, is_super_admin, admission_year, degree_duration_years, semester_duration_months`;

export default function StudyRoomMembersScreen({ route, navigation }) {
  const { roomId, isOwner } = route.params;
  const { theme } = useSettings();
  const [members, setMembers] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);

  useFocusEffect(useCallback(() => { load(); }, []));

  async function load() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);

      const { data: approved } = await supabase
        .from('study_room_members')
        .select(`*, user:user_id (${USER_FIELDS})`)
        .eq('room_id', roomId)
        .eq('status', 'approved')
        .order('joined_at', { ascending: true });
      setMembers(approved || []);

      if (isOwner) {
        const { data: pend } = await supabase
          .from('study_room_members')
          .select(`*, user:user_id (${USER_FIELDS})`)
          .eq('room_id', roomId)
          .eq('status', 'pending')
          .order('joined_at', { ascending: true });
        setPending(pend || []);
      } else {
        setPending([]);
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function approve(memberId) {
    try {
      const { error } = await supabase.rpc('approve_study_room_member', { p_member_id: memberId });
      if (error) throw error;
      Alert.alert('Approved ✅', 'Member added to the study room.');
      load();
    } catch (e) { Alert.alert('Error', e.message); }
  }

  async function reject(memberId) {
    try {
      const { error } = await supabase.rpc('reject_study_room_member', { p_member_id: memberId });
      if (error) throw error;
      load();
    } catch (e) { Alert.alert('Error', e.message); }
  }

  async function removeMember(memberId) {
    Alert.alert('Remove Member', 'Remove this member from the room?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          const { error } = await supabase.rpc('remove_study_room_member', { p_member_id: memberId });
          if (error) throw error;
          load();
        } catch (e) { Alert.alert('Error', e.message); }
      }}
    ]);
  }

  const renderPending = ({ item }) => {
    const u = item.user || {};
    const name = u.full_name || u.username || 'User';
    return (
      <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]}>{name}</Text>
          <Text style={[styles.meta, { color: theme.subText }]}>@{u.username} • {u.role || u.account_type}</Text>
        </View>
        <TouchableOpacity style={styles.approveBtn} onPress={() => approve(item.id)}>
          <Text style={styles.approveText}>Approve</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.rejectBtn} onPress={() => reject(item.id)}>
          <Text style={styles.rejectText}>Reject</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderMember = ({ item }) => {
    const u = item.user || {};
    const name = u.full_name || u.username || 'User';
    const badge = calculateAcademicStatus(u);
    const isMe = item.user_id === currentUserId;
    const isOwnerMember = item.role === 'owner';

    return (
      <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={[styles.name, { color: theme.text }]}>{name}{isMe ? ' (You)' : ''}</Text>
            {isOwnerMember && <View style={styles.ownerTag}><Text style={styles.ownerTagText}>👑 Owner</Text></View>}
            {u.is_super_admin && <View style={styles.adminTag}><Text style={styles.adminTagText}>👑 Super Admin</Text></View>}
            {!u.is_super_admin && u.is_admin && <View style={styles.modTag}><Text style={styles.modTagText}>🛡️ Moderator</Text></View>}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
              <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>{badge.badgeLabel}</Text>
            </View>
          </View>
        </View>
        {isOwner && !isMe && !isOwnerMember && (
          <TouchableOpacity style={styles.removeBtn} onPress={() => removeMember(item.id)}>
            <Text style={styles.removeText}>Remove</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return <View style={[styles.loader, { backgroundColor: theme.background }]}><ActivityIndicator size="large" color="#8b5cf6" /></View>;
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>👥 Members ({members.length})</Text>
        <View style={{ width: 50 }} />
      </View>

      <FlatList
        data={members}
        keyExtractor={(item) => item.id}
        renderItem={renderMember}
        contentContainerStyle={{ padding: 15 }}
        ListHeaderComponent={
          isOwner && pending.length > 0 ? (
            <View style={{ marginBottom: 15 }}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>⏳ Pending Requests ({pending.length})</Text>
              {pending.map((p) => <View key={p.id}>{renderPending({ item: p })}</View>)}
              <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 15 }]}>✅ Approved Members ({members.length})</Text>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 8 },

  row: {
    flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12,
    borderWidth: 1, marginBottom: 8,
  },
  name: { fontSize: 14, fontWeight: 'bold' },
  meta: { fontSize: 11, marginTop: 2 },
  ownerTag: { backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginLeft: 6 },
  ownerTagText: { fontSize: 10, fontWeight: 'bold', color: '#92400e' },
  adminTag: { backgroundColor: '#ede9fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginLeft: 4 },
  adminTagText: { fontSize: 10, fontWeight: 'bold', color: '#6d28d9' },
  modTag: { backgroundColor: '#e0f2fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginLeft: 4 },
  modTagText: { fontSize: 10, fontWeight: 'bold', color: '#0369a1' },
  badgeInline: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },

  approveBtn: { backgroundColor: '#10b981', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, marginLeft: 6 },
  approveText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  rejectBtn: { backgroundColor: '#fee2e2', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, marginLeft: 6 },
  rejectText: { color: '#dc2626', fontSize: 12, fontWeight: 'bold' },
  removeBtn: { backgroundColor: '#fee2e2', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, marginLeft: 8 },
  removeText: { color: '#dc2626', fontSize: 12, fontWeight: 'bold' },
});