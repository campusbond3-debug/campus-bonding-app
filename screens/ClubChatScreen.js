import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, Platform, KeyboardAvoidingView, Image, Animated
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';

const SENDER_FIELDS = `id, full_name, username, avatar_url, role, account_type, academic_badge, is_admin, is_super_admin, admission_year, degree_duration_years, semester_duration_months`;

/** Chat bubble — fade + slide-up entrance (matches StudyRoomChat pattern) */
function ClubChatBubble({ item, isMine, roleLabel, onLongPress }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  const s = item.sender || {};
  const badge = calculateAcademicStatus(s);
  const displayName = s.full_name || s.username || 'User';
  const firstLetter = displayName.charAt(0).toUpperCase();

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      <TouchableOpacity
        activeOpacity={0.85}
        onLongPress={onLongPress}
        style={[styles.msgRow, isMine && { flexDirection: 'row-reverse' }]}
      >
        {!isMine && (
          <View style={styles.avatarWrap}>
            {s.avatar_url ? (
              <Image source={{ uri: s.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}><Text style={styles.avatarText}>{firstLetter}</Text></View>
            )}
          </View>
        )}
        <View style={[styles.msgBubble, isMine ? styles.msgMine : styles.msgTheirs]}>
          {!isMine && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
              <Text style={[styles.senderName, { color: '#1e293b' }]}>{displayName}</Text>
              {roleLabel && (
                <View style={styles.roleTag}>
                  <Text style={styles.roleTagText}>{roleLabel}</Text>
                </View>
              )}
              <View style={[styles.tagBadge, { backgroundColor: badge.badgeBg }]}>
                <Text style={[styles.tagBadgeText, { color: badge.badgeColor }]}>{badge.badgeLabel}</Text>
              </View>
            </View>
          )}
          <Text style={[styles.msgText, isMine ? { color: '#fff' } : { color: '#1e293b' }]}>{item.content}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function ClubChatScreen({ route, navigation }) {
  const { club } = route.params;
  const { theme } = useSettings();

  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [canModerate, setCanModerate] = useState(false);

  const flatListRef = useRef(null);
  const profileCacheRef = useRef({});
  const currentUserProfileRef = useRef(null);
  const roleMapRef = useRef({});
  const channelRef = useRef(null);

  useFocusEffect(useCallback(() => { init(); return () => cleanup(); }, []));

  function cleanup() {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  }

  async function init() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      // Membership check
      const { data: myMember } = await supabase
        .from('club_members')
        .select('role, status')
        .eq('club_id', club.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!myMember || myMember.status !== 'approved') {
        Alert.alert('Access Denied', 'Only approved club members can access the chat.');
        navigation.goBack();
        return;
      }

      // Fetch my full profile (also used for instant optimistic messages)
      const { data: profile } = await supabase
        .from('profiles')
        .select(SENDER_FIELDS)
        .eq('id', user.id)
        .single();
      currentUserProfileRef.current = profile || null;
      if (profile) profileCacheRef.current[user.id] = profile;

      const role = (myMember.role || '').toLowerCase();
      const canMod =
        !!profile?.is_super_admin ||
        club.created_by === user.id ||
        ['advisor', 'president'].includes(role);
      setCanModerate(canMod);

      // Load all approved members for role labels
      const { data: members } = await supabase
        .from('club_members')
        .select(`user_id, role, user:user_id (${SENDER_FIELDS})`)
        .eq('club_id', club.id)
        .eq('status', 'approved');

      const rmap = {};
      (members || []).forEach(m => {
        rmap[m.user_id] = (m.role || 'member').toLowerCase();
        if (m.user) profileCacheRef.current[m.user_id] = m.user;
      });
      roleMapRef.current = rmap;

      // Load messages
      const { data: msgs } = await supabase
        .from('club_messages')
        .select(`*, sender:sender_id (${SENDER_FIELDS})`)
        .eq('club_id', club.id)
        .order('created_at', { ascending: true })
        .limit(200);
      setMessages(msgs || []);

      // Realtime subscribe
      const channel = supabase
        .channel(`club_chat_${club.id}`)
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'club_messages', filter: `club_id=eq.${club.id}` },
          async (payload) => {
            const nm = payload.new;
            let sender = profileCacheRef.current[nm.sender_id];
            if (!sender) {
              const { data: p } = await supabase.from('profiles').select(SENDER_FIELDS).eq('id', nm.sender_id).single();
              if (p) { profileCacheRef.current[nm.sender_id] = p; sender = p; }
            }
            setMessages(prev => {
              // already have real message?
              if (prev.some(m => m.id === nm.id || m._realId === nm.id)) return prev;

              // reconcile any pending optimistic message from me with same content
              if (nm.sender_id === currentUserId) {
                const optIdx = prev.findIndex(
                  m => m._optimistic && !m._realId && m.sender_id === nm.sender_id && m.content === nm.content
                );
                if (optIdx !== -1) {
                  const next = [...prev];
                  next[optIdx] = {
                    ...next[optIdx],
                    _realId: nm.id,
                    _optimistic: false,
                    created_at: nm.created_at,
                    sender: sender || next[optIdx].sender,
                  };
                  return next;
                }
              }

              return [...prev, { ...nm, sender }];
            });
            setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);
          }
        )
        .on('postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'club_messages', filter: `club_id=eq.${club.id}` },
          (payload) => {
            setMessages(prev => prev.filter(m => m.id !== payload.old.id && m._realId !== payload.old.id));
          }
        )
        .subscribe();
      channelRef.current = channel;

      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 300);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  // ⚡ INSTANT OPTIMISTIC SEND — 0ms UI update
  async function handleSend() {
    const text = newMsg.trim();
    if (!text || !currentUserId) return;
    if (text.length > 2000) return Alert.alert('Too Long', 'Max 2000 characters.');

    // 1) Synchronous UI update — message appears instantly
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      club_id: club.id,
      sender_id: currentUserId,
      content: text,
      created_at: new Date().toISOString(),
      sender: currentUserProfileRef.current || {},
      _optimistic: true,
    };

    setNewMsg('');
    setMessages(prev => [...prev, optimisticMsg]);
    requestAnimationFrame(() => flatListRef.current?.scrollToEnd({ animated: true }));

    // 2) Background DB insert — reconcile without changing list key (no re-animation)
    try {
      const { data: realMsg, error } = await supabase
        .from('club_messages')
        .insert({
          club_id: club.id,
          sender_id: currentUserId,
          content: text,
        })
        .select(`*, sender:sender_id (${SENDER_FIELDS})`)
        .single();

      if (error) throw error;

      setMessages(prev => prev.map(m => {
        if (m.id !== tempId) return m;
        return {
          ...m,
          _realId: realMsg.id,
          _optimistic: false,
          created_at: realMsg.created_at,
          sender: realMsg.sender || m.sender,
        };
      }));
    } catch (e) {
      // rollback on failure
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setNewMsg(text);
      Alert.alert('Error', e.message || 'Failed to send message');
    }
  }

  function handleLongPress(msg) {
    const isMine = msg.sender_id === currentUserId;
    if (!isMine && !canModerate) return;
    if (msg._optimistic && !msg._realId) {
      Alert.alert('Sending...', 'Please wait a moment.');
      return;
    }
    const targetId = msg._realId || msg.id;

    Alert.alert('Message Options', '', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: '🗑️ Delete Message',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('club_messages').delete().eq('id', targetId);
          if (error) Alert.alert('Error', error.message);
          else setMessages(prev => prev.filter(m => m.id !== msg.id && m._realId !== targetId));
        }
      }
    ]);
  }

  function getRoleLabel(userId) {
    const role = roleMapRef.current[userId];
    switch (role) {
      case 'advisor': return '👨‍🏫 Advisor';
      case 'president': return '👑 President';
      case 'general_secretary': return '📝 GS';
      case 'committee': return '🛡️ Committee';
      default: return null;
    }
  }

  const renderMessage = ({ item }) => {
    const isMine = item.sender_id === currentUserId;
    return (
      <ClubChatBubble
        item={item}
        isMine={isMine}
        roleLabel={isMine ? null : getRoleLabel(item.sender_id)}
        onLongPress={() => handleLongPress(item)}
      />
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          💬 {club.name}
        </Text>
        <View style={{ width: 50 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={{ padding: 12 }}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: theme.subText, marginTop: 40 }}>
              No messages yet. Start the conversation! 💬
            </Text>
          }
        />

        <View style={[styles.inputRow, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text }]}
            placeholder="Type a message..."
            placeholderTextColor="#94a3b8"
            value={newMsg}
            onChangeText={setNewMsg}
            multiline
          />
          <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
            <Text style={styles.sendBtnText}>Send</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
  headerTitle: { fontSize: 16, fontWeight: 'bold', flex: 1, textAlign: 'center', marginHorizontal: 8 },

  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8 },
  avatarWrap: { marginRight: 8 },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
  avatarFallback: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  msgBubble: { padding: 10, borderRadius: 14, maxWidth: '78%' },
  msgMine: { backgroundColor: '#8b5cf6', borderBottomRightRadius: 4 },
  msgTheirs: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderBottomLeftRadius: 4 },
  senderName: { fontSize: 12, fontWeight: 'bold', marginRight: 4 },
  roleTag: { backgroundColor: '#ede9fe', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginRight: 3 },
  roleTagText: { fontSize: 9, color: '#6d28d9', fontWeight: 'bold' },
  tagBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 },
  tagBadgeText: { fontSize: 9, fontWeight: 'bold' },
  msgText: { fontSize: 14, lineHeight: 20 },

  inputRow: { flexDirection: 'row', padding: 10, borderTopWidth: 1, alignItems: 'center' },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, maxHeight: 100, fontSize: 14 },
  sendBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, marginLeft: 8 },
  sendBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});