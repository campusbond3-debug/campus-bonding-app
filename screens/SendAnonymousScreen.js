import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, Platform, Modal, ScrollView, KeyboardAvoidingView, Image
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';

export default function SendAnonymousScreen({ navigation }) {
  const { theme } = useSettings();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);

  const [composeVisible, setComposeVisible] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useFocusEffect(useCallback(() => { loadUsers(); }, []));

  async function loadUsers() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url, role, account_type, academic_badge, admission_year, degree_duration_years, semester_duration_months, university:university_id (name, short_name)')
        .eq('allow_anonymous', true)
        .eq('is_approved', true)
        .eq('is_suspended', false)
        .order('full_name', { ascending: true })
        .limit(200);
      if (error) throw error;
      setUsers((data || []).filter(u => u.id !== user?.id));
    } catch (e) { Alert.alert('Error', e.message); }
    finally { setLoading(false); }
  }

  const filtered = users.filter(u => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (u.full_name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q);
  });

  function openCompose(user) {
    setSelectedUser(user);
    setMessage('');
    setComposeVisible(true);
  }

  async function handleSend() {
    if (!message.trim()) return Alert.alert('Empty', 'Please write a message.');
    if (message.length > 500) return Alert.alert('Too Long', 'Max 500 characters.');
    setSending(true);
    try {
      const { error } = await supabase.rpc('send_anonymous_message', {
        p_receiver_id: selectedUser.id,
        p_content: message.trim(),
      });
      if (error) throw error;
      setComposeVisible(false);
      Alert.alert('Sent ✅', `Your anonymous message has been sent. The recipient won't see your name.`);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally { setSending(false); }
  }

  const renderUser = ({ item }) => {
    const badge = calculateAcademicStatus(item);
    const displayName = item.full_name || item.username || 'User';
    const uniShort = item.university?.short_name || item.university?.name || '';

    return (
      <TouchableOpacity
        style={[styles.userRow, { backgroundColor: theme.card, borderColor: theme.border }]}
        onPress={() => openCompose(item)}
      >
        <View style={styles.avatarWrap}>
          {item.avatar_url
            ? <Image source={{ uri: item.avatar_url }} style={styles.avatarImg} />
            : <Text style={styles.avatarTxt}>{(displayName[0] || '?').toUpperCase()}</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]}>{displayName}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 3 }}>
            <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
              <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>{badge.badgeLabel}</Text>
            </View>
            {uniShort ? <Text style={[styles.meta, { color: theme.subText }]}>  🏛️ {uniShort}</Text> : null}
          </View>
        </View>
        <Text style={{ fontSize: 18 }}>✉️</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>🕵️ Send Anonymous</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={[styles.searchBox, { backgroundColor: theme.headerBg }]}>
        <TextInput
          style={[styles.searchInput, { backgroundColor: theme.inputBg, color: theme.text }]}
          placeholder="Search people..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderUser}
          contentContainerStyle={{ padding: 15 }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: theme.subText, marginTop: 40, lineHeight: 20 }}>
              {search ? 'No matching users.' : 'No users are accepting anonymous messages right now.'}
            </Text>
          }
        />
      )}

      <Modal visible={composeVisible} animationType="slide" transparent onRequestClose={() => setComposeVisible(false)}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={[styles.modalBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>🕵️ Anonymous Message</Text>
              <Text style={[styles.modalSub, { color: theme.subText }]}>
                To: {selectedUser?.full_name || selectedUser?.username}
              </Text>
              <Text style={[styles.modalNote, { color: theme.subText }]}>
                🔒 Your name, university and badge will NOT be shown to the recipient.
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text }]}
                placeholder="Write your anonymous message (max 500 chars)..."
                placeholderTextColor="#94a3b8"
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={500}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                <TouchableOpacity onPress={() => setComposeVisible(false)} style={{ padding: 10, marginRight: 6 }}>
                  <Text style={{ color: '#64748b', fontWeight: 'bold' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.sendBtn} onPress={handleSend} disabled={sending}>
                  {sending ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>Send 🕵️</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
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
  searchBox: { paddingHorizontal: 15, paddingVertical: 10 },
  searchInput: { borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 14 },

  userRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
  avatarWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  avatarTxt: { color: '#fff', fontWeight: 'bold', fontSize: 18 },
  name: { fontSize: 15, fontWeight: 'bold', textTransform: 'capitalize' },
  badgeInline: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  meta: { fontSize: 11 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '92%', borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  modalSub: { fontSize: 13, marginTop: 4 },
  modalNote: { fontSize: 11, marginTop: 8, lineHeight: 16 },
  input: { borderRadius: 10, padding: 12, fontSize: 14, minHeight: 100, marginTop: 10, textAlignVertical: 'top' },
  sendBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
});